import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const sql=name=>readFileSync(new URL('../sql/'+name,import.meta.url),'utf8').replace(/^\s*--.*$/gm,'').trim();
const catalog=sql('cohort-integration-catalog.sql');
const state=sql('cohort-integration-state.sql');

test('integration preflight is read-only, catalog hashes do not invoke the RPCs',()=>{
 for(const query of [catalog,state]){
  assert.match(query,/^WITH\b/i);
  assert.equal(query.split(';').filter(part=>part.trim()).length,1);
  assert.doesNotMatch(query,/\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|TRUNCATE\s+TABLE|ALTER\s+TABLE|DROP\s+\w+|CREATE\s+\w+|GRANT\s+\w+\s+ON|REVOKE\s+\w+\s+ON)\b/i);
  assert.doesNotMatch(query,/\b(?:SELECT|PERFORM)\s+(?:public\.lab_|lab_cup\.)\w+\(/i);
 }
 for(const token of ['pg_get_functiondef','definition_fingerprint','tokens_found','tokens_not_found','has_function_privilege','account_xp_visibility','ranking_historical_events','monthly_reading_lives_left','42027','public.lab_my_journey_xp()'])assert.ok(catalog.includes(token),token);
});

test('detect simultaneous active V1/V2 and cohort readers without returning their identities',()=>{
 assert.match(state,/SELECT DISTINCT reader_id FROM lab_cup\.reading_cohort_enrollments WHERE participation='active'/i);
 assert.match(state,/SELECT user_id AS reader_id FROM public\.lab_v2_runs WHERE status='active'\s+UNION\s+SELECT user_id AS reader_id FROM public\.lab_game_runs WHERE status='active'/i);
 assert.match(state,/count\(\*\) FROM active_cohorts c JOIN active_individual s USING\(reader_id\)/);
 assert.match(state,/AS simultaneous_active_readers;/);
 assert.equal((state.match(/SELECT count\(\*\)/g)||[]).length,3);
});
