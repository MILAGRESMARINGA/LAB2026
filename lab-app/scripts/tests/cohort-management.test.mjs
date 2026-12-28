import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {test} from "node:test";
import assert from "node:assert/strict";
const source=(directory,name)=>readFileSync(new URL(`../sql/releases/${directory}/${name}`,import.meta.url),"utf8");
const management=source("cohort-management","20261226231500_cohort_management.sql");
const historical=name=>source("cohort-staging",name);
const {PGlite}=await import(process.env.LAB_COHORT_PGLITE_MODULE||"@electric-sql/pglite");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [lead,colead,reader,reader2,reader3,outsider,manager]=[1,2,3,4,5,6,7].map(id);
const [group,otherGroup,thirdGroup]=[100,101,102].map(id);
const todaySql="(statement_timestamp() at time zone 'America/Sao_Paulo')::date";

async function fixture({historicalMode=false,pilot=false,terminal=false}={}){
 const db=new PGlite();
 const one=async(s,args)=>Object.values((await db.query(s,args)).rows[0]??{})[0];
 const admin=()=>db.exec("RESET ROLE");
 async function own(user,role="authenticated"){
  await admin(); await db.exec("set role "+role);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user??""]);
 }
 const member=(g,u,role="member")=>db.query("insert into public.reading_group_members values($1,$2,$3)",[g,u,role]);
 await db.exec(`
 create role anon;create role authenticated;
 create schema auth;create schema lab_cup;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
 create table public.reading_groups(id uuid primary key,owner_id uuid,archived_at timestamptz,group_kind text);
 create table public.reading_group_members(group_id uuid not null,user_id uuid not null,role text,primary key(group_id,user_id));
 create table public.lab_member_profiles(user_id uuid primary key,full_name text);
 create table public.lab_game_stats(user_id uuid primary key,display_name text,xp integer,day integer,lives integer);
 create table lab_cup.churches(id uuid primary key);
 create table lab_cup.teams(group_id uuid primary key,church_id uuid);
 create table lab_cup.coleaders(group_id uuid,user_id uuid,primary key(group_id,user_id));
 create function lab_cup.group_reader_available(v uuid) returns boolean language sql as $$select exists(select from auth.users where id=v and deleted_at is null and not coalesce(is_anonymous,false) and coalesce(banned_until<now(),true))$$;
 create function lab_cup.is_group_coleader(g uuid,u uuid) returns boolean language sql as $$select exists(select from lab_cup.coleaders where group_id=g and user_id=u)$$;
 create function lab_cup.safe_reader_name(value text) returns text language sql immutable set search_path='' as $$select case when value !~ '[@0-9[:cntrl:]]' then nullif(btrim(value),'') end$$;
 `);
 const draft=readFileSync(new URL("../../supabase/migrations/20261222190000_reading_cohort_private_draft.sql",import.meta.url),"utf8");
 await db.exec(draft);
 if(historicalMode)await db.exec(historical("20261221130301_historical_reading_cohort_registry.sql"));
 if(pilot){
  await db.exec(historical("20261222144000_historical_cohort_pilot_limits.sql"));
  await db.exec(historical("20261222150100_historical_cohort_no_participant_cap.sql"));
  await db.exec(historical("20261222172000_historical_cohort_pilot_family_groups.sql"));
 }
 if(terminal)await db.exec(historical("20261222154500_historical_cohort_terminal_exit.sql"));
 for(const [u,name] of [[lead,"Lider válido"],[colead,"Colider válido"],[reader,"Pessoa leitora"],[reader2,"email@example.test"],[reader3,"Pessoa terceira"],[outsider,"Não membro"],[manager,"Gestão"]]){
  await db.query("insert into auth.users(id) values($1)",[u]);
  await db.query("insert into public.lab_member_profiles values($1,$2)",[u,name]);
  await db.query("insert into public.lab_game_stats values($1,'Leitor LABGAME',273,6,2)",[u]);
 }
 await db.query("insert into public.reading_groups(id,owner_id,group_kind) values($1,$2,'family'),($3,$4,'independent'),($5,$4,'church')",[group,lead,otherGroup,outsider,thirdGroup]);
 for(const u of [lead,colead,reader,reader2,reader3])await member(group,u,u===lead?"leader":"member");
 await member(otherGroup,outsider,"leader");
 await member(thirdGroup,outsider,"leader");
 await db.query("insert into lab_cup.coleaders values($1,$2)",[group,colead]);
 const create=(g,title,key,dateSql=todaySql)=>one(`select public.lab_reading_cohort_management_create($1,$2,${dateSql},$3)`,[g,title,key]);
 const list=g=>one("select public.lab_reading_cohort_management_list($1)",[g]);
 const request=c=>one("select public.lab_reading_cohort_management_request($1)",[c]);
 const decide=(c,u,approve)=>one("select public.lab_reading_cohort_management_decide($1,$2,$3)",[c,u,approve]);
 const close=c=>one("select public.lab_reading_cohort_management_close($1)",[c]);
 return {db,one,admin,own,member,create,list,request,decide,close};
}

test("draft-only environment gets one real registry, permissions, consent, review, dates and closure, without game tables or XP changes",async()=>{
 const f=await fixture();
 const {db,one,own,admin,create,list,request,decide,close}=f;
 try{
  await db.exec(management);
  assert.equal(await one("select to_regclass('lab_cup.reading_cohort_enrollments')"),null);
  assert.equal(await one("select to_regclass('lab_cup.reading_cohort_reader_release')"),null);
  const before=await one("select jsonb_agg(to_jsonb(s) order by s.user_id) from public.lab_game_stats s");
  await own(null,"anon");
  await assert.rejects(list(group),/permission denied for function/);
  await own(null);
  await assert.rejects(list(group),/indisponíveis/);
  for(const user of [outsider,manager]){await own(user);await assert.rejects(list(group),/indisponíveis/);await assert.rejects(create(group,"Turma sem autoridade",id(201)),/indisponíveis/)}
  await own(reader);
  assert.deepEqual(await list(group),[]);
  await assert.rejects(create(group,"Turma sem autoridade",id(201)),/indisponíveis/);
  await assert.rejects(one("select count(*) from lab_cup.reading_cohorts"),/permission denied/);
  await assert.rejects(one("select count(*) from lab_cup.reading_cohort_admissions"),/permission denied/);
  await own(lead);
  const draft=await one("select public.lab_reading_cohort_draft_create($1,'Rascunho original')",[group]);
  await assert.rejects(create(group,"x",id(201)),/nome válido/);
  await assert.rejects(create(group,"Passado",id(201),todaySql+"-1"),/anterior a hoje/);
  const c=await create(group,"Turma oficial",id(201),todaySql+"+1");
  assert.equal(c.status,"scheduled");assert.equal(c.closed_at,null);assert.equal(c.close_reason,null);assert.equal(c.mine,null);
  assert.deepEqual(c.requests,[]);assert.deepEqual(c.totals,{pending:0,approved:0,declined:0,left_gc:0,cancelled:0});
  assert.deepEqual(await create(group,"Turma oficial",id(201),todaySql+"+1"),c,"retry is idempotent");
  await assert.rejects(create(group,"Nome alterado",id(201),todaySql+"+1"),/outros dados/);
  assert.equal((await list(group)).length,1);
  assert.deepEqual(await one("select public.lab_reading_cohort_draft_get($1)",[group]),draft,"draft remains untouched");
  assert.equal(c.id,(await list(group))[0].id);
  const active=await create(group,"Ciclo aberto hoje",id(202));assert.equal(active.status,"open");

  await own(reader);
  assert.equal((await list(group)).find(r=>r.id===c.id).mine,null,"membership does not enroll");
  const r=await request(c.id);
  assert.equal(r.status,"pending");assert.equal(r.decided_at,null);assert.deepEqual(await request(c.id),r);
  assert.equal((await list(group)).find(v=>v.id===c.id).requests,null);
  await assert.rejects(decide(c.id,reader,true),/indisponíveis/);
  await assert.rejects(close(c.id),/indisponíveis/);
  await own(outsider);await assert.rejects(request(c.id),/indisponíveis/);
  await own(reader2);await request(c.id);
  await own(reader3);await request(c.id);
  await own(colead);
  const info=(await list(group)).find(v=>v.id===c.id);
  assert.equal(info.totals.pending,3);assert.equal(info.requests.find(r=>r.reader_id===reader).name,"Pessoa leitora");
  assert.equal(info.requests.find(r=>r.reader_id===reader2).name,"Leitor LABGAME","does not expose email");
  await assert.rejects(decide(c.id,outsider,true),/Não há solicitação/);
  const approved=await decide(c.id,reader,true);
  assert.equal(approved.status,"approved");assert.ok(approved.decided_at);
  assert.deepEqual(await decide(c.id,reader,true),approved);
  await assert.rejects(decide(c.id,reader,false),/não está mais pendente/);
  assert.equal((await decide(c.id,reader2,false)).status,"declined");
  const ended=await close(c.id);
  assert.equal(ended.status,"closed");assert.equal(ended.close_reason,"leader");assert.ok(ended.closed_at);
  assert.deepEqual(ended.totals,{pending:0,approved:1,declined:1,left_gc:0,cancelled:1});
  assert.deepEqual(await close(c.id),ended,"repeat closure does not change history");
  await assert.rejects(decide(c.id,reader3,true),/não está mais pendente/);
  await own(reader);assert.equal((await request(c.id)).status,"approved");
  await own(reader3);assert.equal((await request(c.id)).status,"cancelled");
  await own(lead);await assert.rejects(request(c.id),/encerrada/);
  await admin();
  assert.deepEqual(await one("select jsonb_agg(to_jsonb(s) order by s.user_id) from public.lab_game_stats s"),before);
  assert.equal(await one("select count(*)::int from lab_cup.reading_cohorts"),2);
  assert.equal(await one("select count(*)::int from lab_cup.reading_cohort_admissions"),3);
  assert.equal(await one("select count(*)::int from public.reading_group_members"),7,"no changes to memberships");
 }finally{await db.close()}
});

test("GC exit is terminal, re-entry doesn't revive, archive closes without erasing requests",async()=>{
 const {db,one,own,admin,member,create,list,request,decide}=await fixture();
 try{
  await db.exec(management);await own(lead);
  const c=await create(group,"Grupo em leitura",id(301));
  const c2=await create(group,"Outro ciclo",id(302));
  await own(reader);await request(c.id);await request(c2.id);
  await own(reader2);await request(c.id);
  await own(lead);await decide(c.id,reader,true);
  await admin();
  await db.query("delete from public.reading_group_members where group_id=$1 and user_id=$2",[group,reader]);
  assert.equal(await one("select status from lab_cup.reading_cohort_admissions where cohort_id=$1 and reader_id=$2",[c.id,reader]),"left_gc");
  assert.equal(await one("select status from lab_cup.reading_cohort_admissions where cohort_id=$1 and reader_id=$2",[c2.id,reader]),"left_gc");
  await own(reader);await assert.rejects(list(group),/indisponíveis/);
  await admin();await member(group,reader);
  await own(reader);assert.equal((await request(c.id)).status,"left_gc");
  await own(lead);await assert.rejects(decide(c.id,reader,true),/não está mais pendente/);
  await admin();
  await db.exec("begin");
  await db.query("update public.reading_groups set archived_at=now() where id=$1",[group]);
  await db.query("delete from public.reading_group_members where group_id=$1",[group]);
  await db.exec("commit");
  assert.equal(await one("select management_close_reason from lab_cup.reading_cohorts where id=$1",[c.id]),"group_archived");
  assert.equal(await one("select management_close_reason from lab_cup.reading_cohorts where id=$1",[c2.id]),"group_archived");
  assert.equal(await one("select count(*)::int from lab_cup.reading_cohort_admissions"),3);
  assert.equal(await one("select status from lab_cup.reading_cohort_admissions where cohort_id=$1 and reader_id=$2",[c.id,reader2]),"left_gc");
  await own(lead);await assert.rejects(list(group),/indisponíveis/);
 }finally{await db.close()}
});

test("existing historical registry and pilot are preserved, managed approvals never become engine enrollments",async()=>{
 const {db,one,own,admin,create,list,request,decide,close}=await fixture({historicalMode:true,pilot:true,terminal:true});
 const join=c=>one("select public.lab_reading_cohort_join($1)",[c]);
 const legacyCreate=g=>one("select public.lab_reading_cohort_create($1,'Competição histórica')",[g]);
 const functionSource=sig=>one("select prosrc from pg_proc where oid=to_regprocedure($1)",[sig]);
 try{
  await db.query("insert into lab_cup.churches values($1)",[id(900)]);
  await db.query("insert into lab_cup.reading_cohort_pilot_scope(church_id,allow_independent) values($1,true)",[id(900)]);
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  await own(lead);const legacy=(await legacyCreate(group)).id;
  await own(reader);assert.equal((await join(legacy)).code,"enrolled");
  await admin();
  const before=await one("select to_jsonb(c) from lab_cup.reading_cohorts c where id=$1",[legacy]);
  const enrollment=await one("select to_jsonb(e) from lab_cup.reading_cohort_enrollments e where cohort_id=$1",[legacy]);
  const fnBefore=await functionSource("public.lab_reading_cohort_join(uuid)");
  const listBefore=await functionSource("public.lab_reading_cohort_list(uuid)");
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=false");
  await db.exec(management);
  assert.equal(await one("select enabled from lab_cup.reading_cohort_reader_release"),false);
  assert.equal(await functionSource("public.lab_reading_cohort_join(uuid)"),fnBefore);
  assert.equal(await functionSource("public.lab_reading_cohort_list(uuid)"),listBefore);
  assert.deepEqual(await one("select to_jsonb(c)-'management_mode'-'starts_on'-'management_request_id'-'management_close_reason' from lab_cup.reading_cohorts c where id=$1",[legacy]),before);
  assert.deepEqual(await one("select to_jsonb(e) from lab_cup.reading_cohort_enrollments e where cohort_id=$1",[legacy]),enrollment);
  await own(lead);assert.deepEqual(await list(group),[]);
  const m=await create(group,"Ciclo administrativo",id(401));
  await create(group,"Ciclo administrativo 2",id(402));await create(group,"Ciclo administrativo 3",id(403));
  await own(outsider);await create(thirdGroup,"Fora do escopo piloto (gestão)",id(404));
  await own(reader2);assert.equal((await request(m.id)).status,"pending");
  assert.equal((await join(m.id)).code,"reader_disabled");
  await own(lead);assert.equal((await decide(m.id,reader2,true)).status,"approved");
  await assert.rejects(close(legacy),/indisponíveis/);
  await assert.rejects(request(legacy),/indisponíveis/);
  await admin();
  assert.equal(await one("select count(*)::int from lab_cup.reading_cohort_enrollments"),1);
  await assert.rejects(db.query("insert into lab_cup.reading_cohort_enrollments(cohort_id,reader_id,enrolled_at,stage_activated_at) values($1,$2,now(),now())",[m.id,reader2]),/motor competitivo não liberado/);
  await assert.rejects(db.query("update lab_cup.reading_cohorts set management_mode='competitive',starts_on=null,management_request_id=null where id=$1",[m.id]),/não pode mudar/);
  await assert.rejects(db.query("insert into lab_cup.reading_cohort_admissions(cohort_id,reader_id) values($1,$2)",[legacy,reader2]),/não pertence/);

  // Simulate even a FUTURE enabled reader in this disposable DB only.
  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  await own(reader2);
  await assert.rejects(join(m.id),/motor competitivo não liberado/);
  const legacyJoined=await join(legacy);assert.equal(legacyJoined.code,"enrolled","old competitive behavior untouched");
  const legacyList=await one("select public.lab_reading_cohort_list($1)",[group]);
  assert.equal(legacyList.find(r=>r.id===m.id).management_mode,"administrative","old UI filters managed rows by discriminator");
  assert.equal(legacyList.find(r=>r.id===legacy).totals.enrolled,2);
  await own(lead);
  assert.ok((await legacyCreate(group)).id,"admin rows do not consume existing pilot slots");
  await assert.rejects(legacyCreate(group),/lab_pilot_cohort_limit/);
  await own(outsider);await assert.rejects(legacyCreate(thirdGroup),/lab_pilot_group_not_allowed/);
  await admin();
  assert.equal(await one("select count(*)::int from lab_cup.reading_cohort_enrollments where cohort_id=$1",[m.id]),0);
  assert.equal(await one("select count(*)::int from lab_cup.reading_cohort_life_debits"),0);
  assert.deepEqual(await one("select to_jsonb(e) from lab_cup.reading_cohort_enrollments e where cohort_id=$1 and reader_id=$2",[legacy,reader]),enrollment);
 }finally{await db.close()}
});

test("unrecognized pilot guard fails atomically instead of overwriting a remote variant",async()=>{
 const {db,one}=await fixture({historicalMode:true,pilot:true});
 try{
  await db.exec("create or replace function lab_cup.reading_cohort_pilot_check_creation() returns trigger language plpgsql as $$begin return new;end$$;");
  await assert.rejects(db.exec(management),/prior pilot creation guard differs/);
  await db.exec("rollback");
  assert.equal(await one("select to_regclass('lab_cup.reading_cohort_admissions')"),null);
  assert.equal(await one("select exists(select from information_schema.columns where table_schema='lab_cup' and table_name='reading_cohorts' and column_name='management_mode')"),false);
 }finally{await db.close()}
});
