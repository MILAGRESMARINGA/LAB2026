
const {PGlite}=await import(process.env.LAB_COHORT_PGLITE_MODULE ?? "@electric-sql/pglite");
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base=new URL("../../supabase/migrations/",import.meta.url);
const prior=readFileSync(new URL("20261214000500_reading_communities.sql",base),"utf8");
const guard=prior.slice(prior.indexOf("create or replace function lab_cup.enforce_one_gc_membership"),prior.indexOf("create function lab_cup.check_reading_team_link"));
const db=new PGlite();
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [leader,reader,rival,outsider]=[1,2,3,4].map(id);
const [churchA,churchB,indepA,indepB,legacyA,closed]=[11,12,13,14,15,16].map(id);
const [tokenA,tokenB,tokenIA,tokenIB,tokenL,tokenClosed,tokenExpired,tokenRevoked]=[21,22,23,24,25,26,27,28].map(id);
const exact=(x,y)=>assert.deepEqual(x,y);
const one=async(s,args)=>{let res=await db.query(s,args);return Object.values(res.rows[0])[0]};
const user=async uid=>{await db.exec("RESET ROLE; SET ROLE authenticated;");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid])};
const rpc=(action,d)=>one("select public.lab_reading_community($1,$2::jsonb)",[action,JSON.stringify(d)]);
const legacyCup=(action,d)=>one("select public.lab_cup($1,$2::jsonb)",[action,JSON.stringify(d)]);
const accept=token=>rpc("request_shared_invite",{token});
const inspect=async(uid,g)=>{await db.exec("RESET ROLE");return (await db.query("select r.state,exists(select 1 from public.reading_group_members m where m.group_id=$1 and m.user_id=$2) as member from (select true) t left join lab_cup.reading_group_requests r on r.group_id=$1 and r.user_id=$2",[g,uid])).rows[0];};
const check=async(uid,g,state,member)=>exact(await inspect(uid,g),{state,member});
try{
await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create schema lab_cup;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.reading_groups(id uuid primary key,owner_id uuid not null,archived_at timestamptz,name text);
create table public.reading_group_members(group_id uuid not null,user_id uuid not null,role text,primary key(group_id,user_id));
create table public.reading_group_invites(group_id uuid primary key,invite_token uuid unique);
create table lab_cup.gc_links(token uuid primary key,issuer uuid not null,group_id uuid not null,expires_at timestamptz);
create table lab_cup.reading_invite_declines(token uuid,user_id uuid,primary key(token,user_id));
create table lab_cup.reading_group_requests(group_id uuid,user_id uuid,state text not null default 'pending',created_at timestamptz not null default now(),primary key(group_id,user_id));
create table lab_cup.teams(group_id uuid primary key,church_id uuid,congregation_id uuid);
create table lab_cup.memberships(user_id uuid,church_id uuid,congregation_id uuid);
create table lab_cup.players(user_id uuid,alias text,active boolean);
create table public.lab_game_stats(user_id uuid,display_name text);
create function lab_cup.group_reader_available(v uuid) returns boolean language sql as $$select exists(select from auth.users where id=v and deleted_at is null and not coalesce(is_anonymous,false) and coalesce(banned_until<now(),true))$$;
create function lab_cup.group_access(v uuid) returns table(owner_access boolean) language sql as $$select exists(select from public.reading_groups where id=v and owner_id=auth.uid() and archived_at is null)$$;
create function lab_cup.is_group_coleader(uuid,uuid) returns boolean language sql as $$select false$$;
-- Only non-targeted church routes are mocked; preview matches expiry, group, and issuer checks.
create function lab_cup.church_before_cnpj(p_action text,p_data jsonb) returns jsonb language plpgsql as $$
declare payload jsonb;
begin
 if p_action<>'church_preview' then raise exception 'Unexpected stub path'; end if;
 select jsonb_build_object('name',g.name,'church',null) into payload
 from lab_cup.gc_links l join public.reading_groups g on g.id=l.group_id and g.owner_id=l.issuer
 where l.token=(p_data->>'token')::uuid and g.archived_at is null and l.expires_at>clock_timestamp() for share of g,l;
 if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;
 return payload;
end $$;
`.replaceAll("\\`","`"));
await db.exec(guard);
await db.exec("create trigger cup_one_gc_per_user before insert or update of group_id,user_id on public.reading_group_members for each row execute function lab_cup.enforce_one_gc_membership();");
await db.exec(readFileSync(new URL("20261222152500_shared_invite_requests.sql",base),"utf8"));
await db.exec(`create function public.lab_reading_community(p_action text,p_data jsonb) returns jsonb language sql security definer set search_path='' as $$select lab_cup.reading_community(p_action,p_data)$$; create function public.lab_cup(p_action text,p_data jsonb) returns jsonb language sql security definer set search_path='' as $$select lab_cup.church(p_action,p_data)$$;`.replaceAll("\\`","`"));
for(const uid of [leader,reader,rival,outsider])await db.query("insert into auth.users(id) values($1)",[uid]);
for(const g of [churchA,churchB,indepA,indepB,legacyA,closed])await db.query("insert into public.reading_groups(id,owner_id,name,archived_at) values($1,$2,'Grupo teste',case when $1::uuid=$3::uuid then now() end)",[g,leader,closed]);
for(const g of [churchA,churchB])await db.query("insert into lab_cup.teams(group_id) values($1)",[g]);
for(const [g,t,days] of [[churchA,tokenA,1],[churchB,tokenB,1],[indepA,tokenIA,1],[indepB,tokenIB,1],[closed,tokenClosed,1],[indepA,tokenExpired,-1]])await db.query("insert into lab_cup.gc_links values($1,$2,$3,now()+$4::int*interval '1 day')",[t,leader,g,days]);
await db.query("insert into public.reading_group_invites values($1,$2)",[legacyA,tokenL]);

await user(reader);
exact((await rpc("invite",{token:tokenA})).request_state,undefined);
exact((await accept(tokenA)).request_state,"pending");
exact((await rpc("accept",{token:tokenA})).joined,false);
exact((await rpc("invite",{token:tokenA})).request_state,"pending");
exact((await accept(tokenB)).request_state,"pending");
await check(reader,churchA,"pending",false);await check(reader,churchB,"pending",false);
console.log("PASS: modern share requests stay pending, retry is idempotent and no membership is created");

await user(outsider);
await assert.rejects(rpc("review",{group:churchA,reader,approve:true}),/Somente o líder/);
await user(leader);
exact((await rpc("requests",{group:churchA})).map(r=>r.reader),[reader]);
await rpc("review",{group:churchA,reader,approve:true});
await assert.rejects(rpc("review",{group:churchB,reader,approve:true}),/já participa de um grupo de igreja/);
await check(reader,churchA,"accepted",true);await check(reader,churchB,"pending",false);
await user(reader);
exact((await accept(tokenA)).joined,true);
await assert.rejects(accept(tokenB),/já participa de um grupo de igreja/);
console.log("PASS: nonleader denied; leader approves; same-member reads correctly; second church GC denied at admission and at request");

await user(reader);
exact((await legacyCup("church_accept",{token:tokenIA})).request_state,"pending");
exact((await accept(tokenIB)).request_state,"pending");
exact(await one("select public.join_reading_group($1)",[tokenL]),legacyA);
await check(reader,indepA,"pending",false);await check(reader,legacyA,"pending",false);
await user(leader);
for(const group of [indepA,indepB,legacyA]) await rpc("review",{group,reader,approve:true});
for(const g of [churchA,indepA,indepB,legacyA])await check(reader,g,"accepted",true);
console.log("PASS: both legacy paths enqueue and multiple independent memberships coexist with one church GC");

await user(rival);
exact((await accept(tokenIB)).request_state,"pending");
await user(leader);
await rpc("review",{group:indepB,reader:rival,approve:false});
await user(rival);
exact((await accept(tokenIB)).request_state,"declined");
exact((await rpc("decline",{token:tokenIA})).dismissed,true);
exact((await accept(tokenIA)).dismissed,true);
for(const t of [tokenClosed,tokenExpired,tokenRevoked])await assert.rejects(accept(t),/inválido, cancelado ou expirado/);
await check(rival,indepB,"declined",false);await check(rival,indepA,null,false);
console.log("PASS: refusals, user dismissals, closed, expired and invalid links do not admit readers");
} finally {await db.close()}
