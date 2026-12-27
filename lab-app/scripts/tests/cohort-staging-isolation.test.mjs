import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const staging=new URL('../sql/releases/cohort-staging/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('manifest.json',staging),'utf8'));
const source=filename=>readFileSync(new URL(filename,staging),'utf8');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const md5=body=>createHash('md5').update(body).digest('hex');
const functionBody=(file,name)=>file.match(new RegExp('create(?: or replace)? function '+name.replace('.','\\.')+'[\\s\\S]+?as \\$fn\\$([\\s\\S]*?)\\$fn\\$;','i'))?.[1];

test('staging SQL archive preserves all seven source contracts and is excluded from automatic migration path',()=>{
 assert.equal(manifest.deployment,'staging_only_manual_review_no_auto_apply');
 assert.match(manifest.source_commit,/^[0-9a-f]{40}$/);
 assert.equal(manifest.files.length,7);
 const automatic=readdirSync(new URL('../../supabase/migrations/',import.meta.url));
 const archived=readdirSync(staging).filter(name=>/^\d{14}_.*\.sql$/.test(name));
 assert.deepEqual(archived.sort(),manifest.files.map(item=>item.filename).sort());
 for(const item of manifest.files){
  assert.equal(sha(readFileSync(new URL(item.filename,staging))),item.sha256,item.filename);
  assert.ok(!automatic.some(name=>name.slice(15)===item.filename.slice(15)),item.filename+' must not enter db push');
 }
});
test('journal preflight recognizes source identity even when migration journal uses its own version',()=>{
 const sql=source('journal-preflight.sql');
 for(const {filename,version} of manifest.files){
  assert.ok(sql.includes(version));
  assert.ok(sql.includes(filename.slice(15,-4)));
 }
 assert.match(sql,/j\.version=s\.version OR regexp_replace/);
 assert.match(sql,/RECONCILE_ALREADY_RECORDED/);
 assert.match(sql,/NOT_RECORDED_REQUIRES_SCHEMA_PREFLIGHT/);
 assert.equal(manifest.files.filter(file=>file.observed_staging_journal_version_2026_12_26===null).length,2);
});
test('pending schema preflight has exact prior function bodies and blocks reapplying terminal exit',()=>{
 const guard=source('pending-schema-preflight.sql');
 const registry=source('20261221130301_historical_reading_cohort_registry.sql');
 const pilot=source('20261222144000_historical_cohort_pilot_limits.sql');
 for(const [body,name] of [[registry,'public.lab_reading_cohort_list'],[pilot,'lab_cup.reading_cohort_pilot_open_cap']]){
  const result=functionBody(body,name);
  assert.ok(result,name);assert.ok(guard.includes(md5(result)),name);
 }
 assert.match(guard,/object_exists_do_not_reapply/);
 assert.match(guard,/base_body_differs/);
 assert.match(guard,/reading_cohort_enrollments_participation_v2_check/);
 assert.match(guard,/lab_reading_cohort_leave/);
 for(const sql of [guard,source('journal-preflight.sql')]){
  assert.doesNotMatch(sql.replace(/^\s*--.*$/gm,''),/\b(?:INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+TABLE|GRANT\s+\w+\s+ON|REVOKE\s+\w+\s+ON)\b/i);
 }
});
