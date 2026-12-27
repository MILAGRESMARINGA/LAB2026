import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";

const sql=readFileSync(new URL("../sql/releases/cohort-staging/20261221130301_historical_reading_cohort_registry.sql",import.meta.url),"utf8");
const pglite=process.env.LAB_COHORT_PGLITE_MODULE||'@electric-sql/pglite';
const actors={
 leader:"00000000-0000-4000-8000-000000000001",
 late:"00000000-0000-4000-8000-000000000002",
 outsider:"00000000-0000-4000-8000-000000000003",
 coleader:"00000000-0000-4000-8000-000000000004",
 anonymous:"00000000-0000-4000-8000-000000000005",
};
const gc="00000000-0000-4000-8000-000000000010";
const baseSchema=`
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key, deleted_at timestamptz, banned_until timestamptz, is_anonymous boolean default false);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to anon,authenticated;
create schema lab_cup;
grant usage on schema lab_cup to anon,authenticated;
create table public.reading_groups(id uuid primary key, archived_at timestamptz);
create table public.reading_group_members(group_id uuid,user_id uuid,role text,primary key(group_id,user_id));
create table lab_cup.group_coleaders(group_id uuid,user_id uuid,primary key(group_id,user_id));
create function lab_cup.group_reader_available(p_reader uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from auth.users u where u.id=p_reader and u.deleted_at is null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now()))
$$;
create function lab_cup.is_group_coleader(p_group uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from lab_cup.group_coleaders c where c.group_id=p_group and c.user_id=p_user)
$$;
`;

test("registry migration keeps participants data in a private, denied-by-default schema",()=>{
 assert.match(sql,/primary key \(cohort_id,reader_id\)/);
 assert.match(sql,/unique index reading_cohort_one_active_per_reader/);
 assert.match(sql,/America\/Sao_Paulo/);
 assert.match(sql,/revoke all on lab_cup\.reading_cohorts,lab_cup\.reading_cohort_enrollments,lab_cup\.reading_cohort_life_debits\s+from public,anon,authenticated/);
 assert.doesNotMatch(sql,/lab_v2_plan_chapters|lab_game_progress|lab_game_xp/);
 for(const table of ["reading_cohorts","reading_cohort_enrollments","reading_cohort_life_debits"]){
  assert.match(sql,new RegExp("alter table lab_cup\\."+table+" enable row level security","i"));
 }
 assert.match(sql,/revoke all on function lab_cup\.reading_cohort_resolve\(uuid,uuid,timestamptz\) from public,anon,authenticated/);
});

test("cohort migration executes against disposable Postgres-WASM with authorization and temporal behavior",{
 skip:!pglite&&"Set LAB_COHORT_PGLITE_MODULE to an installed @electric-sql/pglite dist/index.js path"
},async()=>{
 const {PGlite}=await import(pglite);
 const db=new PGlite();
 try{
  await db.exec(baseSchema);
  await db.exec(sql);
  for(const actor of Object.values(actors))await db.query("insert into auth.users(id) values($1)",[actor]);
  await db.query("update auth.users set is_anonymous=true where id=$1",[actors.anonymous]);
  await db.query("insert into public.reading_groups(id) values($1)",[gc]);
  for(const actor of ["leader","late","coleader","anonymous"]){
   await db.query("insert into public.reading_group_members(group_id,user_id,role) values($1,$2,$3)",[gc,actors[actor],actor==="leader"?"leader":"member"]);
  }
  await db.query("insert into lab_cup.group_coleaders(group_id,user_id) values($1,$2)",[gc,actors.coleader]);
  async function asReader(actor,query,params=[],role="authenticated"){
   await db.exec("set role "+role);
   await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actors[actor]??""]);
   try{return (await db.query(query,params)).rows[0]?.data;}
   finally{await db.exec("reset role");}
  }
  const metadata="select public.lab_reading_cohort_list($1) data";
  const create="select public.lab_reading_cohort_create($1,$2) data";
  const join="select public.lab_reading_cohort_join($1) data";
  const sync="select public.lab_reading_cohort_sync($1) data";
  const state="select lab_cup.reading_cohort_resolve($1,$2,$3) data";
  await assert.rejects(asReader("late",create,[gc,"Primeira"]),{code:"42501"});
  await assert.rejects(asReader("outsider",metadata,[gc]),{code:"42501"});
  await assert.rejects(asReader("anonymous",metadata,[gc]),{code:"42501"});
  await assert.rejects(asReader("leader",metadata,[gc],"anon"),{code:"42501"});
  await assert.rejects(asReader("late","select * from lab_cup.reading_cohort_enrollments"),{code:"42501"});
  await assert.rejects(asReader("late",state,[gc,actors.late,"2027-01-01T00:00:00Z"]),{code:"42501"});

  assert.equal((await asReader("leader",create,[gc,"Primeira"])).code,"reader_disabled");
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  const first=await asReader("leader",create,[gc,"Primeira"]);
  const second=await asReader("coleader",create,[gc,"Recomeço"]);
  const third=await asReader("leader",create,[gc,"Rodada nova"]);
  await db.query("update lab_cup.reading_cohorts set opened_at=$1",["2026-12-21T00:00:00Z"]);
  assert.equal(first.plan_id,"historica-2027-v1");
  const leaderEntry=await asReader("leader",join,[first.id]);
  assert.equal(leaderEntry.code,"enrolled");
  // Move the earlier reader forward without altering the later entrant's state.
  // Authentication still uses server time; these are privileged fixture operations.
  await db.query("update lab_cup.reading_cohort_enrollments set stage_number=61,completed_stages=60,cohort_xp=600 where reader_id=$1",[actors.leader]);
  const lateEntry=await asReader("late",join,[first.id]);
  assert.equal(lateEntry.enrollment.stage_number,1);
  assert.equal(lateEntry.enrollment.cohort_xp,0);
  assert.equal((await asReader("late",join,[first.id])).code,"already_enrolled");
  assert.deepEqual(await asReader("late",join,[second.id]),{code:"another_active_enrollment",active_cohort_id:first.id});
  await assert.rejects(asReader("outsider",join,[first.id]),{code:"42501"});
  assert.equal(await asReader("outsider",sync,[first.id]),null);
  const publicRoster=(await asReader("late",metadata,[gc])).find(row=>row.id===first.id);
  assert.equal(publicRoster.roster,null);
  assert.equal(publicRoster.mine.stage_number,1);
  const leaderRoster=(await asReader("leader",metadata,[gc])).find(row=>row.id===first.id);
  assert.equal(leaderRoster.roster.length,2);
  assert.equal(leaderRoster.roster.find(row=>row.reader_id===actors.leader).stage_number,61);

  // Jan 30, 20:00Z + 30 hours = Jan 31, 23:00 in São Paulo.
  // Three rescue days remain pinned to January despite resolving in February.
  await db.query("update lab_cup.reading_cohort_enrollments set enrolled_at=$2,stage_activated_at=$2 where reader_id=$1",[actors.late,"2027-01-30T20:00:00Z"]);
  const resolve=async(at,cohort=first.id)=> (await db.query(state,[cohort,actors.late,at])).rows[0].data;
  assert.equal((await resolve("2027-02-04T02:00:00Z")).participation,"active");
  assert.equal((await resolve("2027-02-04T02:00:00Z")).participation,"active");
  let debits=(await db.query("select incident_month::text, count(*)::int as lives from lab_cup.reading_cohort_life_debits group by incident_month")).rows;
  assert.deepEqual(debits,[{incident_month:"2027-01-01",lives:3}]);
  assert.equal((await resolve("2027-02-04T02:00:00.001Z")).participation,"eliminated");
  const blocked=await asReader("late",join,[first.id]);
  assert.equal(blocked.code,"cannot_rejoin");
  assert.equal(blocked.enrollment.participation,"eliminated");
  const alive=(await asReader("leader",metadata,[gc])).find(row=>row.id===first.id);
  assert.equal(alive.closed_at,null);
  assert.equal(alive.totals.active,1);
  assert.equal(alive.mine.completed_stages,60);
  assert.equal((await asReader("late",join,[second.id])).enrollment.stage_number,1);

  // February starts with a new balance; same-period charges never replenish
  // merely because the reader entered another cohort. A cohort with no active
  // participant closes and leaves terminal history.
  await db.query("update lab_cup.reading_cohort_enrollments set enrolled_at=$2,stage_activated_at=$2 where cohort_id=$1 and reader_id=$3",[second.id,"2027-02-10T20:00:00Z",actors.late]);
  assert.equal((await resolve("2027-02-15T02:00:01Z",second.id)).participation,"eliminated");
  assert.equal((await asReader("late",join,[second.id])).code,"cannot_rejoin");
  assert.equal((await asReader("late",metadata,[gc])).find(row=>row.id===second.id).outcome,"ended_early");
  assert.equal((await asReader("late",join,[third.id])).enrollment.cohort_xp,0);
  await db.query("update lab_cup.reading_cohort_enrollments set enrolled_at=$2,stage_activated_at=$2 where cohort_id=$1 and reader_id=$3",[third.id,"2027-02-20T20:00:00Z",actors.late]);
  assert.equal((await resolve("2027-02-22T02:00:01Z",third.id)).participation,"eliminated");
  debits=(await db.query("select incident_month::text, count(*)::int as lives from lab_cup.reading_cohort_life_debits group by incident_month order by incident_month")).rows;
  assert.deepEqual(debits,[{incident_month:"2027-01-01",lives:3},{incident_month:"2027-02-01",lives:3}]);
 }finally{
  await db.close();
 }
});

const readerSql=readFileSync(new URL("../sql/releases/cohort-staging/20261221130537_historical_reading_cohort_reader.sql",import.meta.url),"utf8");
const plan=JSON.parse(readFileSync(new URL("../../src/domain/historical-plan-2027.json",import.meta.url),"utf8")).map(lanes=>lanes.flat());
const minReaderSql=readFileSync(new URL("../../supabase/migrations/202610160109_server_side_reading_speed_guard.sql",import.meta.url),"utf8");
const actualMinDuration=minReaderSql.match(/CREATE OR REPLACE FUNCTION public\.lab_chapter_minimum_read_seconds[\s\S]+?FROM PUBLIC, anon, authenticated;/)?.[0];

test("historical reader seeds precisely the approved ordered plan, with no public timestamp override",()=>{
 const slots=[...readerSql.matchAll(/^\s+\((\d+),'([:\d,]+)'\),?$/gm)];
 assert.equal(slots.length,365);
 for(const [i,match] of slots.entries()){
  assert.equal(+match[1],i+1);
  assert.deepEqual(match[2].split(","),plan[i]);
 }
 assert.equal(plan.flat().length,1189);
 assert.equal(new Set(plan.flat()).size,1189);
 assert.match(sql,/enabled boolean not null default false/);
 assert.match(sql,/completion_cohort_xp smallint not null default 0/);
 assert.match(readerSql,/revoke all on function lab_cup\.reading_cohort_chapter_step\(uuid,int,text,text,timestamptz\)\s+from public,anon,authenticated/);
 assert.doesNotMatch(readerSql,/lab_v2_plan_chapters|lab_game_progress|lab_game_xp/);
});

test("disposable Postgres confirms 1,189 ordered chapters over all 365 staged days with server-only timing and score", {
 skip:!pglite&&"Set LAB_COHORT_PGLITE_MODULE to installed @electric-sql/pglite dist/index.js",
 timeout:120000
},async()=>{
 const {PGlite}=await import(pglite);
 const db=new PGlite();
 try{
  assert.ok(actualMinDuration);
  await db.exec(baseSchema);
  await db.exec("create table public.lab_bible_verses(edition text,chapter_id text,verse_text text)");
  await db.exec(actualMinDuration);
  await db.exec(sql);
  await db.exec(readerSql);
  await db.query("insert into public.lab_bible_verses select 'ALM1911',id,'Texto bíblico de teste' from unnest($1::text[]) as id",[plan.flat()]);
  for(const actor of Object.values(actors))await db.query("insert into auth.users(id) values($1)",[actor]);
  await db.query("insert into public.reading_groups(id) values($1)",[gc]);
  await db.query("insert into public.reading_group_members(group_id,user_id,role) values($1,$2,'leader'),($1,$3,'member'),($1,$4,'member')",[gc,actors.leader,actors.late,actors.coleader]);
  async function asReader(actor,query,params=[],role="authenticated"){
   await db.exec("set role "+role);
   await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actors[actor]??""]);
   try{return (await db.query(query,params)).rows[0]?.data;}
   finally{await db.exec("reset role");}
  }
  const create="select public.lab_reading_cohort_create($1,$2) data";
  const join="select public.lab_reading_cohort_join($1) data";
  const begin="select public.lab_reading_cohort_begin_chapter($1,$2,$3) data";
  const confirm="select public.lab_reading_cohort_confirm_chapter($1,$2,$3) data";
  const trusted="select lab_cup.reading_cohort_chapter_step($1,$2,$3,$4,$5) data";
  assert.equal((await asReader("leader",create,[gc,"Bíblia inteira"])).code,"reader_disabled");
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true,completion_cohort_xp=25");
  const cohort=await asReader("leader",create,[gc,"Bíblia inteira"]);
  const joined=await asReader("late",join,[cohort.id]);
  const start=Date.parse(joined.enrollment.stage_activated_at);
  const at=(ms)=>new Date(start+ms).toISOString();
  const genesis=plan[0][0];
  const args=[cohort.id,1,genesis];
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=false");
  assert.equal((await asReader("late",begin,args)).code,"reader_disabled");
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  await assert.rejects(asReader("late",trusted,[...args,"begin",at(0)]),{code:"42501"});
  await assert.rejects(asReader("late",begin,args,"anon"),{code:"42501"});
  assert.equal((await asReader("outsider",begin,args)).code,"enrollment_required");
  assert.equal((await asReader("leader",begin,args)).code,"enrollment_required");
  assert.equal((await asReader("late",confirm,args)).code,"open_chapter_first");
  const readerState="select public.lab_reading_cohort_reader_state($1) data";
  assert.equal((await asReader("late",readerState,[cohort.id])).next_chapter_id,genesis);
  assert.equal((await asReader("outsider",readerState,[cohort.id])).code,"enrollment_required");
  assert.equal((await asReader("late",begin,[cohort.id,1,plan[0][1]])).code,"chapter_out_of_order");
  assert.equal((await asReader("late",begin,[cohort.id,1,plan[1][0]])).code,"chapter_not_in_stage");
  assert.equal((await asReader("late",begin,[cohort.id,365,plan[364].at(-1)])).code,"stage_locked");
  const opening=await asReader("late",begin,args);
  assert.equal(opening.code,"reading_open");
  assert.equal((await asReader("late",begin,args)).eligible_at,opening.eligible_at);
  assert.equal((await asReader("late",confirm,args)).code,"reading_too_fast");
  assert.equal((await db.query(trusted,[...args,"confirm",opening.eligible_at])).rows[0].data.code,"confirmed");
  const duplicate=await asReader("late",confirm,args);
  assert.equal(duplicate.code,"already_confirmed");
  assert.equal(duplicate.earned_cohort_xp,0);
  await assert.rejects(asReader("late","select * from lab_cup.reading_cohort_stage_awards"),{code:"42501"});

  // PGlite has one connection; this replays the trusted server path, not races
  // across independent PostgREST workers. The public boundary was checked above.
  // Use a SQL loop to exercise the same transactional function 2,376 times.
  const latestRole=actors.late;
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[latestRole]);
  await db.exec(`
    do $replay$
    declare
     v_cohort uuid:='${cohort.id}';
     v_reader uuid:='${latestRole}';
     v_start timestamptz:='${joined.enrollment.stage_activated_at}';
     v_at timestamptz;
     v_open jsonb;
     v_step jsonb;
     target record;
    begin
     for target in select * from lab_cup.reading_cohort_plan order by stage_number,slot loop
      if target.stage_number=1 and target.slot=1 then continue; end if;
      v_at:=v_start+(target.stage_number-1)*interval '24 hours'+(target.slot-1)*interval '60 seconds';
      v_open:=lab_cup.reading_cohort_chapter_step(v_cohort,target.stage_number,target.chapter_id,'begin',v_at);
      if v_open->>'code'<>'reading_open' then raise exception 'Falhou abertura %: %',target.stage_number,v_open; end if;
      v_step:=lab_cup.reading_cohort_chapter_step(v_cohort,target.stage_number,target.chapter_id,'confirm',(v_open->>'eligible_at')::timestamptz);
      if v_step->>'code'<>'confirmed' then raise exception 'Falhou confirmação %: %',target.stage_number,v_step; end if;
     end loop;
     if v_step->>'earned_personal_base_xp'<>'30' or v_step->>'earned_cohort_xp'<>'55'
      then raise exception 'Pontuação final incorreta: %',v_step; end if;
    end;
    $replay$;`);
  const scoreboard=(await db.query(`select
   sum(personal_base_xp)::int as personal_xp,sum(cohort_bonus_xp)::int as group_bonus,count(*)::int as stages
   from lab_cup.reading_cohort_stage_awards a where a.cohort_id=$1`,[cohort.id])).rows[0];
  assert.deepEqual(scoreboard,{personal_xp:11890,group_bonus:25,stages:365});
  const completion=(await asReader("late","select public.lab_reading_cohort_list($1) data",[gc]))[0];
  assert.equal(completion.mine.participation,"completed");
  assert.equal(completion.mine.cohort_xp,11915);
  assert.equal(completion.totals.completed,1);
  assert.equal(completion.outcome,"completed");
  const last=await asReader("late",confirm,[cohort.id,365,"66:22"]);
  assert.equal(last.code,"already_confirmed");
  assert.equal(last.earned_personal_base_xp,0);
  assert.equal((await asReader("late",join,[cohort.id])).code,"cannot_rejoin");

  // Finishing Day 1 does not suspend the clock. Day 2 becomes active at +24h
  // and expires even though this reader never opened any Day 2 chapter.
  const idle=await asReader("leader",create,[gc,"Ausência depois do dia 1"]);
  const idleEnrollment=await asReader("coleader",join,[idle.id]);
  const idleStart=Date.parse(idleEnrollment.enrollment.stage_activated_at);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actors.coleader]);
  for(const [index,chapter] of plan[0].entries()){
   const beginAt=new Date(idleStart+1000+index*60000).toISOString();
   const event=(await db.query(trusted,[idle.id,1,chapter,"begin",beginAt])).rows[0].data;
   assert.equal(event.code,"reading_open");
   assert.equal((await db.query(trusted,[idle.id,1,chapter,"confirm",event.eligible_at])).rows[0].data.code,"confirmed");
  }
  assert.equal((await asReader("coleader",readerState,[idle.id])).code,"stage_wait");
  const fourMisses=new Date(idleStart+(24+30+72)*3600000+1).toISOString();
  const missed=(await db.query("select lab_cup.reading_cohort_resolve($1,$2,$3) data",
    [idle.id,actors.coleader,fourMisses])).rows[0].data;
  assert.equal(missed.stage_number,2);
  assert.equal(missed.completed_stages,1);
  assert.equal(missed.participation,"eliminated");
  assert.equal((await asReader("coleader",join,[idle.id])).code,"cannot_rejoin");
 }finally{
  await db.close();
 }
});

const studySql=readFileSync(new URL("../sql/releases/cohort-staging/20261221193422_historical_reader_study_release.sql",import.meta.url),"utf8");
const legacyStudySql=readFileSync(new URL("../../supabase/migrations/20261218000400_restrict_reader_to_journey.sql",import.meta.url),"utf8");
const originalReleaseFunctions=legacyStudySql.split('DROP POLICY "Read complete daily bread"')[0];

test("study adapter changes only release lookup and keeps the existing identity and service boundaries",()=>{
 const replaced=studySql.slice(studySql.indexOf("CREATE OR REPLACE FUNCTION public.lab_released_chapters_for"),studySql.lastIndexOf("commit;")).trim();
 const original=originalReleaseFunctions.slice(originalReleaseFunctions.indexOf("CREATE FUNCTION public.lab_released_chapters_for"),originalReleaseFunctions.indexOf("CREATE FUNCTION public.lab_reader_chapters()")).trim();
 assert.equal(replaced.replace("CREATE OR REPLACE FUNCTION","CREATE FUNCTION").replace("\n UNION\n SELECT p.chapter_id FROM lab_cup.historical_reader_study_chapters(p_user) p;",";"),original);
 assert.match(studySql,/revoke all on function lab_cup\.historical_reader_study_chapters\(uuid\) from public,anon,authenticated,service_role;/);
 assert.doesNotMatch(studySql,/update lab_cup\.reading_cohort_reader_release/);
});

test("historical Pão Diário uses own server-opened or confirmed chapters alongside unchanged V1 access", {
 skip:!pglite&&"Set LAB_COHORT_PGLITE_MODULE to installed @electric-sql/pglite dist/index.js"
},async()=>{
 const {PGlite}=await import(pglite);
 const db=new PGlite();
 try{
  await db.exec(baseSchema);
  await db.exec(`
   create role service_role;
   create table public.lab_bible_verses(edition text,chapter_id text,verse_text text);
   create table public.lab_game_runs(id uuid,user_id uuid,status text,started_on date,completed_days int);
   create table public.lab_game_chapter_checks(run_id uuid,chapter_id text);
   create table public.lab_game_plan_chapters(version int,day_number int,chapter_id text);
   create table public.lab_v2_runs(id uuid,user_id uuid,status text,plan_length int);
   create table public.lab_v2_stages(run_id uuid,day_number int,activated_at timestamptz,completed_at timestamptz,transitioned_at timestamptz);
   create table public.lab_v2_chapter_checks(run_id uuid,chapter_id text);
   create table public.lab_v2_plan_chapters(plan_length int,day_number int,chapter_id text);
   create table public.chapter_daily_bread(chapter_id text primary key,study jsonb);
   alter table public.chapter_daily_bread enable row level security;
   grant select on public.chapter_daily_bread to authenticated;
  `);
  await db.exec(actualMinDuration);
  await db.exec(sql);
  await db.exec(readerSql);
  await db.exec(originalReleaseFunctions);
  // Match the existing cache policy, which delegates to the authenticated wrapper.
  await db.exec(`create policy "Read released daily bread" on public.chapter_daily_bread for select to authenticated
   using (study is not null and chapter_id in (select chapter_id from public.lab_reader_chapters()));`);
  await db.exec(studySql);
  const [genesis,psalm]=plan[0];
  const legacyConfirmed="66:22";
  const legacyRun="00000000-0000-4000-8000-000000000030";
  await db.query("insert into public.lab_bible_verses select 'ALM1911',id,'Texto bíblico de teste' from unnest($1::text[]) as id",[[genesis,psalm]]);
  await db.query("insert into public.chapter_daily_bread select id,'{}'::jsonb from unnest($1::text[]) as id",[[genesis,psalm,legacyConfirmed]]);
  for(const actor of [actors.leader,actors.late,actors.outsider])await db.query("insert into auth.users(id) values($1)",[actor]);
  await db.query("insert into public.reading_groups values($1,null)",[gc]);
  await db.query("insert into public.reading_group_members values($1,$2,'leader'),($1,$3,'member')",[gc,actors.leader,actors.late]);
  await db.query("insert into public.lab_game_runs values($1,$2,'completed',current_date,365)",[legacyRun,actors.late]);
  await db.query("insert into public.lab_game_chapter_checks values($1,$2)",[legacyRun,legacyConfirmed]);
  async function asReader(actor,query,params=[],role="authenticated"){
   await db.exec("set role "+role);
   await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actors[actor]??""]);
   try{return (await db.query(query,params)).rows;}
   finally{await db.exec("reset role");}
  }
  const cache="select chapter_id from public.chapter_daily_bread order by chapter_id";
  const list=async(actor)=> (await asReader(actor,cache)).map(r=>r.chapter_id);
  assert.deepEqual(await list("late"),[legacyConfirmed]);
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  const cohort=(await asReader("leader","select public.lab_reading_cohort_create($1,$2) data",[gc,"Pão Diário"] ))[0].data;
  await asReader("late","select public.lab_reading_cohort_join($1)",[cohort.id]);
  assert.deepEqual(await list("late"),[legacyConfirmed]);
  const open=(await asReader("late","select public.lab_reading_cohort_begin_chapter($1,1,$2) data",[cohort.id,genesis]))[0].data;
  assert.equal(open.code,"reading_open");
  assert.deepEqual(await list("late"),[genesis,legacyConfirmed]);
  assert.deepEqual(await list("leader"),[]);
  assert.deepEqual(await list("outsider"),[]);
  assert.deepEqual((await asReader("leader","select chapter_id from public.lab_released_chapters_for($1) order by chapter_id",[actors.late],"service_role")).map(r=>r.chapter_id),[genesis,legacyConfirmed]);
  await assert.rejects(asReader("leader","select chapter_id from public.lab_released_chapters_for($1)",[actors.late]),{code:"42501"});
  await assert.rejects(asReader("leader","select chapter_id from lab_cup.historical_reader_study_chapters($1)",[actors.late]),{code:"42501"});

  // Killing release immediately revokes the historical grant without affecting V1.
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=false");
  assert.deepEqual(await list("late"),[legacyConfirmed]);
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actors.late]);
  const confirmed=(await db.query("select lab_cup.reading_cohort_chapter_step($1,1,$2,'confirm',$3) data",[cohort.id,genesis,open.eligible_at])).rows[0].data;
  assert.equal(confirmed.code,"confirmed");
  const nextAt=new Date(Date.parse(open.eligible_at)+1000).toISOString();
  const next=(await db.query("select lab_cup.reading_cohort_chapter_step($1,1,$2,'begin',$3) data",[cohort.id,psalm,nextAt])).rows[0].data;
  assert.equal(next.code,"reading_open");
  // Another fixture surgery tests the current reading window without giving
  // the public lookup or the player an override of the database clock.
  await db.query("update lab_cup.reading_cohort_chapter_sessions set started_at=now()-interval '2 minutes',eligible_at=now()-interval '1 minute' where cohort_id=$1 and confirmed_at is null",[cohort.id]);
  assert.deepEqual(await list("late"),[genesis,psalm,legacyConfirmed].sort());
  await db.query("update lab_cup.reading_cohort_enrollments set enrolled_at=now()-interval '5 days',stage_activated_at=now()-interval '5 days' where cohort_id=$1",[cohort.id]);
  assert.deepEqual(await list("late"),[genesis,legacyConfirmed]);
  await db.query("delete from public.reading_group_members where group_id=$1 and user_id=$2",[gc,actors.late]);
  assert.deepEqual(await list("late"),[genesis,legacyConfirmed]);
 }finally{
  await db.close();
 }
});
