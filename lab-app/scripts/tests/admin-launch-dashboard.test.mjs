import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

const sql=readFileSync(new URL("../../supabase/migrations/20261221140207_admin_launch_read_only_dashboard.sql",import.meta.url),"utf8");
const dryRun=readFileSync(new URL("../operations/launch-purge-dry-run.sql",import.meta.url),"utf8");
const pgModule=process.env.LAB_COHORT_PGLITE_MODULE;
test("admin dashboard and dry-run have no operational mutation path",()=>{
 assert.match(sql,/raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb/);
 assert.match(sql,/s\.id::text=session_id_claim/);
 assert.match(sql,/revoke all on function public\.lab_admin_dashboard\(text\) from public,anon/);
 assert.doesNotMatch(sql,/\b(?:truncate|delete from|insert into|update\s+\w+\.)\b/i);
 assert.match(dryRun,/begin transaction isolation level repeatable read read only/i);
 assert.match(dryRun,/false as authorizes_mutation, false as backup_verified_by_this_script/);
 assert.doesNotMatch(dryRun,/\b(?:select\s+\*|truncate|delete from|insert into|update\s+\w+\.)\b/i);
});

test("disposable PostgreSQL verifies role, current sessions, aggregate-only dashboard and dry-run",{
 skip:!pgModule&&"Set LAB_COHORT_PGLITE_MODULE to an installed @electric-sql/pglite dist/index.js path"
},async()=>{
 const {PGlite}=await import(pgModule);
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon;
   create role authenticated;
   create schema auth;
   create schema lab_cup;
   create schema lab_agent_private;
   grant usage on schema auth to anon,authenticated;
   create table auth.users(id uuid primary key, email_confirmed_at timestamptz,deleted_at timestamptz,
     is_anonymous boolean default false,banned_until timestamptz,raw_app_meta_data jsonb default '{}');
   create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
   create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}') $$;
   create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
   create table lab_cup.churches(id integer,verified boolean);
   create table lab_cup.teams(id integer);
   create table lab_cup.congregacoes(id integer);
   create table lab_cup.archived_group_members(user_id uuid);
   create table lab_cup.players(id integer);
   create table lab_cup.reading_cohorts(id integer);
   create table lab_agent_private.video_account_awards(id integer);
   create table public.reading_groups(id integer,owner_id uuid references auth.users(id),archived_at timestamptz);
   create table public.reading_group_members(user_id uuid);
   create table public.lab_game_runs(id integer);
   create table public.lab_v2_runs(id integer);
   create table public.lab_game_stats(user_id uuid);
   create table public.lab_v2_cycle_awards(id integer);
   create table public.lab_bible_editions(id integer);
   create table public.lab_bible_verses(id integer);
   create table public.lab_game_plan_chapters(id integer);
   create table public.lab_v2_plan_chapters(id integer);
   create table public.chapter_daily_bread(id integer);
   create table public.lab_video_catalog(id integer);
   insert into lab_cup.churches values(1,true);
   insert into lab_cup.reading_cohorts values(1);
   insert into public.lab_bible_verses values(1),(2);
  `);
  await db.exec(sql);
  const owner="00000000-0000-4000-8000-000000000001", player="00000000-0000-4000-8000-000000000002";
  const ownerSession="00000000-0000-4000-8000-000000000003", playerSession="00000000-0000-4000-8000-000000000004";
  await db.query("insert into auth.users(id,email_confirmed_at,raw_app_meta_data) values($1,now(),$2::jsonb),($3,now(),'{}')",[owner,JSON.stringify({labgame_orchestrator_admin:true}),player]);
  await db.query("insert into auth.sessions(id,user_id) values($1,$2),($3,$4)",[ownerSession,owner,playerSession,player]);
  async function call(sub,session_id,action="overview",role="authenticated",spoof=false){
   await db.exec("set role "+role);
   await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub,session_id,app_metadata:{labgame_orchestrator_admin:spoof}})]);
   try{return (await db.query("select public.lab_admin_dashboard($1) result",[action])).rows[0].result;}
   finally{await db.exec("reset role");}
  }
  assert.deepEqual(await call(player,playerSession,"overview","authenticated",true),{allowed:false});
  assert.deepEqual(await call(owner,playerSession),{allowed:false});
  assert.deepEqual(await call(owner,null),{allowed:false});
  assert.deepEqual(await call(owner,ownerSession,"access"),{allowed:true});
  assert.deepEqual((await call(owner,ownerSession)).counts,{auth_total:2,non_admin_users:1,test_users:null,churches:1,
   active_gcs:0,archived_gcs:0,reading_runs_v1:0,reading_runs_v2:0,cohorts:1});
  assert.deepEqual((await call(owner,ownerSession)).purge,{enabled:false,backup_verified:false});
  await assert.rejects(call(owner,ownerSession,"purge"),{code:"22023"});
  await assert.rejects(call(owner,ownerSession,"overview","anon"),{code:"42501"});
  await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1",[ownerSession]);
  assert.deepEqual(await call(owner,ownerSession),{allowed:false});
  const reports=await db.exec(dryRun);
  const report=reports.flatMap(r=>r.rows??[]).find(r=>r.authorizes_mutation===false);
  assert.equal(report.result.non_admin_candidates,1);
  assert.equal(report.result.bible_verses,2);
  assert.equal(report.backup_verified_by_this_script,false);
  assert.equal((await db.query("select count(*)::int total from auth.users")).rows[0].total,2);
 }finally{await db.close();}
});
