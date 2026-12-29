import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";

const migration=readFileSync(new URL("../sql/releases/cohort-staging/20261222144000_historical_cohort_pilot_limits.sql",import.meta.url),"utf8");
const correction=readFileSync(new URL("../sql/releases/cohort-staging/20261222150100_historical_cohort_no_participant_cap.sql",import.meta.url),"utf8");
const familySupport=readFileSync(new URL("../sql/releases/cohort-staging/20261222172000_historical_cohort_pilot_family_groups.sql",import.meta.url),"utf8");
const pglite=process.env.LAB_COHORT_PGLITE_MODULE||'@electric-sql/pglite';
test("pilot migration has no enable or seed step",()=>{
 assert.doesNotMatch(migration,/update\s+lab_cup\.reading_cohort_reader_release|insert\s+into\s+lab_cup\.reading_cohort_pilot_scope/i);
 assert.doesNotMatch(familySupport,/update\s+lab_cup\.reading_cohort_reader_release|insert\s+into\s+lab_cup\.reading_cohort_pilot_scope/i);
 assert.match(migration,/create trigger reading_cohort_pilot_enrollment before insert/i);
});
test("CIA pilot limits are enforced in disposable Postgres across creation and admission",{
 skip:!pglite&&"Set LAB_COHORT_PGLITE_MODULE to @electric-sql/pglite"
},async()=>{
 const {PGlite}=await import(pglite);
 const db=new PGlite();
 const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const gc=uuid(1),ind=uuid(2),family=uuid(7),other=uuid(3),unlisted=uuid(4),cia=uuid(10),otherChurch=uuid(11);
 const c1=uuid(30),c2=uuid(31),c3=uuid(32),ci=uuid(34);
 const add=async(id,g)=>db.query("insert into lab_cup.reading_cohorts(id,gc_id) values($1,$2)",[id,g]);
 const join=async(id,n)=>db.query("insert into lab_cup.reading_cohort_enrollments(cohort_id,reader_id) values($1,$2)",[id,uuid(n)]);
 try{
  await db.exec(`
create schema lab_cup;
create role anon; create role authenticated;
create table lab_cup.churches(id uuid primary key);
create table public.reading_groups(id uuid primary key, archived_at timestamptz, group_kind text);
create table lab_cup.teams(group_id uuid primary key,church_id uuid not null);
create table lab_cup.reading_cohorts(id uuid primary key,gc_id uuid,closed_at timestamptz);
create table lab_cup.reading_cohort_enrollments(cohort_id uuid,reader_id uuid,participation text default 'active',primary key(cohort_id,reader_id));
`);
  await db.exec(migration);
  await db.exec(correction);
  await db.exec(familySupport);
  for(const [id,kind] of [[gc,"church"],[ind,"independent"],[family,"family"],[other,"church"],[unlisted,"church"],[uuid(5),"church"],[uuid(6),"church"]]){
   await db.query("insert into public.reading_groups(id,group_kind) values($1,$2)",[id,kind]);
  }
  for(const id of [cia,otherChurch])await db.query("insert into lab_cup.churches(id) values($1)",[id]);
  for(const [id,church] of [[gc,cia],[other,otherChurch],[unlisted,cia]])await db.query("insert into lab_cup.teams values($1,$2)",[id,church]);
  await assert.rejects(add(c1,gc),/lab_pilot_group_not_allowed/);
  await db.query("insert into lab_cup.reading_cohort_pilot_scope(church_id,allow_independent) values($1,false)",[cia]);
  for(const [id,slot] of [[gc,1],[uuid(5),2],[uuid(6),3]])await db.query("insert into lab_cup.reading_cohort_pilot_gc(gc_id,slot) values($1,$2)",[id,slot]);
  await assert.rejects(db.query("insert into lab_cup.reading_cohort_pilot_gc(gc_id,slot) values($1,4)",[unlisted]),/violates check constraint/);
  await assert.rejects(add(c1,other),/lab_pilot_group_not_allowed/);
  await assert.rejects(add(c1,unlisted),/lab_pilot_group_not_allowed/);
  await add(c1,gc); await add(c2,gc);
  await assert.rejects(add(c3,gc),/lab_pilot_cohort_limit/);
  await assert.rejects(add(ci,ind),/lab_pilot_group_not_allowed/);
  await assert.rejects(add(uuid(41),family),/lab_pilot_group_not_allowed/);
  await db.query("update lab_cup.reading_cohort_pilot_scope set allow_independent=true");
  await add(ci,ind);
  await add(uuid(41),family);
  await add(uuid(42),family);
  await assert.rejects(add(uuid(43),family),/lab_pilot_cohort_limit/);
  for(let n=100;n<141;n++)await join(c1,n);
  const all=await db.query("select count(*)::int as count from lab_cup.reading_cohort_enrollments where cohort_id=$1",[c1]);
  assert.equal(all.rows[0].count,41);
  await db.query("update lab_cup.reading_cohort_enrollments set participation='eliminated' where cohort_id=$1 and reader_id=$2",[c1,uuid(100)]);
  await join(c1,141);
  await join(c2,100);
  await db.query("update lab_cup.reading_cohorts set closed_at=now() where id=$1",[c1]);
  await add(c3,gc);
  const count=await db.query("select count(*)::int as count from lab_cup.reading_cohorts where gc_id=$1",[gc]);
  assert.equal(count.rows[0].count,3);
 }finally{await db.close();}
});
