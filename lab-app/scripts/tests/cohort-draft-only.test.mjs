import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const migration=readFileSync(new URL('../../supabase/migrations/20261222190000_reading_cohort_private_draft.sql',import.meta.url),'utf8');
const pglite=process.env.LAB_COHORT_PGLITE_MODULE||'@electric-sql/pglite';
test('draft migration touches only draft storage and RPCs',()=>{
 assert.doesNotMatch(migration,/reading_cohort_enrollments|reading_cohort_reader_release|reading_cohort_(join|sync|reader_state)|cohort_xp/);
});
test('only exact active leadership can store one private inert draft per group', {skip:!pglite}, async()=>{
 const {PGlite}=await import(pglite);const db=new PGlite();
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const [leader,coleader,member,stale,blocked,outsider]=[1,2,3,4,5,6].map(id);
 const [group,other,archived]=[20,21,22].map(id);
 const scalar=async(q,a=[])=>(await db.query(q,a)).rows[0].v;
 const as=async(u,q,a=[],role='authenticated')=>{
  await db.exec('set role '+role);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u??'']);
  try{return await scalar(q,a)}finally{await db.exec('reset role')}
 };
 const get=(u,g)=>as(u,'select public.lab_reading_cohort_draft_get($1) v',[g]);
 const save=(u,g,t)=>as(u,'select public.lab_reading_cohort_draft_create($1,$2) v',[g,t]);
 try{
  await db.exec(`
    create role anon; create role authenticated; create schema auth; create schema lab_cup;
    create table auth.users(id uuid primary key, blocked boolean not null default false);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.reading_groups(id uuid primary key,archived_at timestamptz);
    create table public.reading_group_members(group_id uuid,user_id uuid,role text,primary key(group_id,user_id));
    create table lab_cup.group_coleaders(group_id uuid,user_id uuid,primary key(group_id,user_id));
    create function lab_cup.group_reader_available(p_reader uuid) returns boolean language sql stable as
      $$ select coalesce((select not blocked from auth.users where id=p_reader),false) $$;
    create function lab_cup.is_group_coleader(p_group_id uuid,p_reader uuid) returns boolean language sql stable as
      $$ select exists(select from lab_cup.group_coleaders where group_id=p_group_id and user_id=p_reader) $$;
  `);
  await db.exec(migration);
  for(const u of [leader,coleader,member,stale,blocked,outsider])await db.query('insert into auth.users values($1,$2)',[u,u===blocked]);
  for(const g of [group,other,archived])await db.query("insert into public.reading_groups values($1,case when $2 then now() end)",[g,g===archived]);
  for(const [g,u,role] of [[group,leader,'leader'],[group,coleader,'member'],[group,member,'member'],[group,blocked,'leader'],[other,outsider,'leader'],[other,coleader,'member'],[archived,leader,'leader']]){
   await db.query('insert into public.reading_group_members values($1,$2,$3)',[g,u,role]);
  }
  for(const [g,u] of [[group,coleader],[group,stale],[other,coleader]])await db.query('insert into lab_cup.group_coleaders values($1,$2)',[g,u]);
  assert.equal(await get(leader,group),null);
  for(const u of [member,stale,blocked,outsider,null]){
   await assert.rejects(save(u,group,'Turma válida'),{code:'42501'});
   await assert.rejects(get(u,group),{code:'42501'});
  }
  await assert.rejects(save(leader,archived,'Turma válida'),{code:'42501'});
  await assert.rejects(save(leader,other,'Turma válida'),{code:'42501'});
  await assert.rejects(as(null,'select public.lab_reading_cohort_draft_get($1) v',[group],'anon'),{code:'42501'});
  await assert.rejects(as(null,'select public.lab_reading_cohort_draft_create($1,$2) v',[group,'Nome válido'],'anon'),{code:'42501'});
  await assert.rejects(as(leader,'select count(*) v from lab_cup.reading_cohort_drafts'),{code:'42501'});
  for(const t of [' ', 'x', 'Nome\nnovo', 'x'.repeat(101)])await assert.rejects(save(leader,group,t),{code:'22023'});
  const first=await save(leader,group,'  Jornada Piloto  ');
  assert.equal(first.status,'draft');assert.equal(first.group_id,group);assert.equal(first.title,'Jornada Piloto');
  assert.deepEqual(Object.keys(first).sort(),['created_at','group_id','status','title']);
  assert.deepEqual(await get(coleader,group),first);
  assert.deepEqual(await save(coleader,group,'Nome diferente'),first);
  assert.equal((await save(coleader,other,'Segundo grupo')).status,'draft');
  assert.equal(await scalar('select count(*)::int v from lab_cup.reading_cohort_drafts'),2);
  assert.equal(await scalar("select to_regclass('lab_cup.reading_cohort_enrollments')::text v"),null);
  assert.equal(await scalar("select to_regprocedure('public.lab_reading_cohort_join(uuid)')::text v"),null);
 }finally{await db.close();}
});
