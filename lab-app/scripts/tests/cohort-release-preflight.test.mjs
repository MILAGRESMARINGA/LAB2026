import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const catalog=readFileSync(new URL('../sql/cohort-catalog-preflight.sql',import.meta.url),'utf8');
const state=readFileSync(new URL('../sql/cohort-state-preflight.sql',import.meta.url),'utf8');
const plan=JSON.parse(readFileSync(new URL('../../src/domain/historical-plan-2027.json',import.meta.url),'utf8'));
const removeLineComments=sql=>sql.replace(/^\s*--.*$/gm,'');
const planChecksum=days=>createHash('md5')
 .update(days.flatMap((day,i)=>day.flat().map((id,j)=>`${i+1}:${j+1}:${id}`)).join('|'),'utf8')
 .digest('hex');

test('cohort diagnostics remain single, read-only queries without invoking product RPCs',()=>{
 for(const file of [catalog,state]){
  const sql=removeLineComments(file).trim();
  assert.match(sql,/^WITH\b/i);
  assert.doesNotMatch(sql,/\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|TRUNCATE\s+(?:TABLE\s+)?\w+\s*;|ALTER\s+TABLE|DROP\s+(?:TABLE|FUNCTION)|CREATE\s+(?:TABLE|FUNCTION)|GRANT\s+\w+\s+ON|REVOKE\s+\w+\s+ON)\b/i);
  assert.doesNotMatch(sql,/\b(?:SELECT|PERFORM)\s+(?:public\.lab_reading_cohort_\w+|lab_cup\.reading_cohort_\w+)\(/i);
  assert.equal(sql.split(';').filter(part=>part.trim()).length,1);
 }
});

test('ordered cohort plan checksum agrees with the canonical 365-day JSON and detects chapter swaps',()=>{
 assert.equal(plan.length,365);
 const chapters=plan.flat(2);
 assert.equal(chapters.length,1189);
 assert.equal(new Set(chapters).size,1189);
 const hash=planChecksum(plan);
 assert.match(state,new RegExp(`plan\\.checksum='${hash}'`));
 assert.match(state,/ORDER BY stage_number,slot/);
 const shuffled=structuredClone(plan);
 [shuffled[0][0][0],shuffled[1][0][0]]=[shuffled[1][0][0],shuffled[0][0][0]];
 assert.deepEqual(shuffled.flat(2).sort(),chapters.sort());
 assert.notEqual(planChecksum(shuffled),hash);
});

test('cohort preflight specifically checks terminal exit, private helper privileges, RLS and the ledger',()=>{
 for(const finding of [
  'table_missing','table_rls_disabled','table_access','rpc_missing','rpc_anon_access',
  'rpc_auth_access_missing','helper_missing','helper_access','security_definer_search_path',
  'membership_exit_trigger_missing','exclusive_active_enrollment_index_missing'
 ])assert.ok(catalog.includes(finding),finding);
 assert.match(catalog,/public\.lab_reading_cohort_leave\(uuid\)/);
 assert.match(catalog,/reading_cohort_on_gc_membership_delete/);
 assert.match(catalog,/has_table_privilege/);
 assert.match(catalog,/has_function_privilege/);
 for(const finding of ['release_flag_closed','canonical_plan_exact','readers_with_multiple_active_enrollments','months_over_three_life_debits','ledger_mismatches'])assert.ok(state.includes(finding),finding);
 assert.match(state,/sum\(personal_base_xp\+cohort_bonus_xp\)/);
 assert.match(state,/HAVING count\(\*\)>3/);
});
