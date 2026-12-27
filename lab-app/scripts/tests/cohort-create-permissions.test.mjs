import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
const migration=name=>readFileSync(new URL((name.includes("historical_cohort")||name.includes("historical_reading_cohort")||name.includes("historical_reader_study_release")?"../sql/releases/cohort-staging/":"../../supabase/migrations/")+name,import.meta.url),"utf8");
const pglite=process.env.LAB_COHORT_PGLITE_MODULE||'@electric-sql/pglite';

test("criação autenticada vale para líderes e colíderes do grupo exato, após liberação e escopo do piloto",{skip:!pglite},async()=>{
 const {PGlite}=await import(pglite);
 const db=new PGlite();
 const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const [leader,colider,member,outsider,independentLeader]=[1,2,3,4,5].map(id);
 const [church,churchGroup,independent,family,unlisted]=[10,11,12,13,14].map(id);
 const scalar=async(sql,args=[])=>(await db.query(sql,args)).rows[0].value;
 const as=async(user,sql,args)=>{
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  try{return await scalar(sql,args);}
  finally{await db.exec("reset role");}
 };
 const list=(user,group)=>as(user,"select public.lab_reading_cohort_list($1) as value",[group]);
 const create=(user,group,title)=>as(user,"select public.lab_reading_cohort_create($1,$2) as value",[group,title]);
 const count=()=>scalar("select count(*)::int as value from lab_cup.reading_cohorts");
 try {
  await db.exec(`
   create role anon; create role authenticated; create schema auth; create schema lab_cup;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table public.reading_groups(id uuid primary key,archived_at timestamptz,group_kind text);
   create table public.reading_group_members(group_id uuid,user_id uuid,role text,primary key(group_id,user_id));
   create table lab_cup.churches(id uuid primary key);
   create table lab_cup.teams(group_id uuid primary key,church_id uuid);
   create table lab_cup.group_coleaders(group_id uuid,user_id uuid,primary key(group_id,user_id));
   create function lab_cup.group_reader_available(p_reader uuid) returns boolean language sql stable as
    $$select exists(select from auth.users where id=p_reader)$$;
   create function lab_cup.is_group_coleader(p_group uuid,p_reader uuid) returns boolean language sql stable as
    $$select exists(select from lab_cup.group_coleaders where group_id=p_group and user_id=p_reader)$$;
  `);
  await db.exec(migration("20261221130301_historical_reading_cohort_registry.sql"));
  await db.exec(migration("20261222144000_historical_cohort_pilot_limits.sql"));
  await db.exec(migration("20261222150100_historical_cohort_no_participant_cap.sql"));
  // A read-only guard confirms the expected pre-terminal/pilot bodies before
  // evaluating the two pending contracts in this disposable database.
  const guard=readFileSync(new URL("../sql/releases/cohort-staging/pending-schema-preflight.sql",import.meta.url),"utf8");
  assert.deepEqual((await db.query(guard)).rows,[]);
  await db.exec(migration("20261222154500_historical_cohort_terminal_exit.sql"));
  await db.exec(migration("20261222172000_historical_cohort_pilot_family_groups.sql"));
  const replayBlockers=(await db.query(guard)).rows;
  assert.ok(replayBlockers.some(row=>row.reason==="base_body_differs"&&row.object==="public.lab_reading_cohort_list(uuid)"));
  assert.ok(replayBlockers.some(row=>row.reason==="object_exists_do_not_reapply"&&row.object==="public.lab_reading_cohort_leave(uuid)"));
  assert.ok(replayBlockers.some(row=>row.reason==="trigger_exists_do_not_reapply"));
  assert.equal(await scalar("select enabled as value from lab_cup.reading_cohort_reader_release"),false);
  for(const a of [leader,colider,member,outsider,independentLeader])await db.query("insert into auth.users values($1)",[a]);
  await db.query("insert into lab_cup.churches values($1)",[church]);
  for(const [group,kind] of [[churchGroup,"church"],[independent,"independent"],[family,"family"],[unlisted,"church"]]){
   await db.query("insert into public.reading_groups(id,group_kind) values($1,$2)",[group,kind]);
  }
  for(const group of [churchGroup,unlisted])await db.query("insert into lab_cup.teams values($1,$2)",[group,church]);
  for(const [group,person,role] of [[churchGroup,leader,"leader"],[churchGroup,colider,"member"],[churchGroup,member,"member"],
   [independent,independentLeader,"leader"],[family,independentLeader,"leader"],[unlisted,leader,"leader"]]){
   await db.query("insert into public.reading_group_members values($1,$2,$3)",[group,person,role]);
  }
  await db.query("insert into lab_cup.group_coleaders values($1,$2)",[churchGroup,colider]);

  assert.deepEqual(await list(leader,churchGroup),[]);
  assert.deepEqual(await list(independentLeader,independent),[]);
  assert.equal(await count(),0,"abrir o grupo/listar turmas não cria linhas");
  assert.deepEqual(await create(leader,churchGroup,"Nome válido"),{code:"reader_disabled"});
  assert.equal(await count(),0);

  await db.exec("update lab_cup.reading_cohort_reader_release set enabled=true");
  await assert.rejects(create(leader,churchGroup,"Nome válido"),{code:"23514",message:"lab_pilot_group_not_allowed"});
  await db.query("insert into lab_cup.reading_cohort_pilot_scope(church_id,allow_independent) values($1,false)",[church]);
  await db.query("insert into lab_cup.reading_cohort_pilot_gc(gc_id,slot) values($1,1)",[churchGroup]);
  await assert.rejects(create(independentLeader,independent,"Nome válido"),{code:"23514",message:"lab_pilot_group_not_allowed"});
  await assert.rejects(create(independentLeader,family,"Nome válido"),{code:"23514",message:"lab_pilot_group_not_allowed"});
  await assert.rejects(create(leader,unlisted,"Nome válido"),{code:"23514",message:"lab_pilot_group_not_allowed"});
  await db.exec("update lab_cup.reading_cohort_pilot_scope set allow_independent=true");
  await assert.rejects(create(member,churchGroup,"Nome válido"),{code:"42501"});
  await assert.rejects(create(outsider,churchGroup,"Nome válido"),{code:"42501"});
  await assert.rejects(create(leader,independent,"Nome válido"),{code:"42501"});
  await assert.rejects(list(outsider,churchGroup),{code:"42501"});
  assert.equal(await count(),0);

  const c=await create(leader,churchGroup,"Grupo da igreja");
  const co=await create(colider,churchGroup,"Colider autorizado");
  const i=await create(independentLeader,independent,"Grupo independente");
  const f=await create(independentLeader,family,"Grupo familiar");
  assert.equal(c.gc_id,churchGroup);assert.equal(co.gc_id,churchGroup);assert.equal(i.gc_id,independent);assert.equal(f.gc_id,family);
  assert.equal(c.title,"Grupo da igreja");assert.equal(i.title,"Grupo independente");
  assert.equal(await count(),4);
  assert.equal(await scalar("select count(*)::int as value from lab_cup.reading_cohort_enrollments"),0,"criar não matricula ninguém");
  await assert.rejects(create(leader,churchGroup,"Terceira turma"),{code:"23514",message:"lab_pilot_cohort_limit"});
  const items=await list(member,churchGroup);
  assert.equal(items.length,2); assert.ok(items.every(row=>row.roster===null));
 }finally{await db.close();}
});
