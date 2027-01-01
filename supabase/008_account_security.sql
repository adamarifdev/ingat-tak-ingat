begin;
-- Each key has one bounded, row-locked sliding window. Counts survive serverless cold starts.
create table iti.budgets(k text primary key, hits timestamptz[] not null, expires timestamptz not null);
create index budgets_expiry on iti.budgets(expires);
create table iti.proofs(
 proof text primary key, expires timestamptz not null, ticket uuid unique default gen_random_uuid(),
 login text, alias text, redeemed boolean not null default false, created boolean not null default false
);
create index proofs_expiry on iti.proofs(expires);
create index proofs_alias on iti.proofs(alias) where redeemed and not created;
create table iti.approved_sessions(sid uuid primary key, player uuid not null);
create table iti.security_events(
 hour timestamptz, event text, subject uuid, occurrences bigint not null default 1,
 primary key(hour,event,subject)
);
alter table iti.budgets enable row level security;
alter table iti.proofs enable row level security;
alter table iti.approved_sessions enable row level security;
alter table iti.security_events enable row level security;
revoke all on iti.budgets,iti.proofs,iti.approved_sessions,iti.security_events from public,anon,authenticated,service_role;

create function iti.report(event_name text, player_id uuid default null)
returns void language sql set search_path='' as $$
 insert into iti.security_events as e(hour,event,subject)
 values(date_trunc('hour',now()),event_name,coalesce(player_id,'00000000-0000-0000-0000-000000000000'))
 on conflict(hour,event,subject) do update set occurrences=e.occurrences+1
$$;

create function iti.sweep() returns void language plpgsql set search_path='' as $$
begin
 -- At most one pass per hour, on demand. Never run a worker or a per-frame check.
 if exists(select from iti.budgets where k='sweep' and expires>now()) then return; end if;
 if not pg_try_advisory_xact_lock(7943811) then return; end if;
 insert into iti.budgets values('sweep','{}',now()+interval '1 hour')
 on conflict(k) do update set expires=excluded.expires;
 delete from iti.budgets where expires<=now();
 delete from iti.proofs where expires<=now();
 delete from iti.security_events where hour<now()-interval '14 days';
 delete from iti.limits where started<now()-interval '1 day';
 delete from iti.approved_sessions a where not exists(select from auth.sessions s where s.id=a.sid);
 delete from iti.invites where expires<=now();
end $$;

-- Negative result is seconds until the oldest hit expires. A probe locks without charging.
create function iti.budget(bucket text, maximum int, seconds int, charge boolean default true)
returns int language plpgsql set search_path='' as $$
declare times timestamptz[]; t timestamptz; span interval:=make_interval(secs=>seconds);
begin
 insert into iti.budgets values(bucket,'{}',clock_timestamp()+span) on conflict do nothing;
 select hits into strict times from iti.budgets where k=bucket for update;
 t:=clock_timestamp();
 select coalesce(array_agg(h order by h),'{}') into times from unnest(times) h where h>t-span;
 if cardinality(times)>=maximum then
   return -greatest(1,ceil(extract(epoch from times[1]+span-t))::int);
 end if;
 if charge then
   times:=array_append(times,t);
   update iti.budgets set hits=times,expires=t+span where k=bucket;
 end if;
 return cardinality(times);
end $$;

create function public.iti_auth_gate(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 net text:=args->>'network'; acct text:=args->>'account'; pair text:=net||acct;
 n int; f int; nf int; tries int; wait_for int:=0; grant_id uuid; u uuid; sid uuid;
begin
 if not exists(select from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
   or coalesce(net,'') !~ '^[a-f0-9]{64}$' or coalesce(acct,'') !~ '^[a-f0-9]{64}$'
   then raise exception 'access denied' using errcode='42501'; end if;
 if op in ('register','login') then perform iti.sweep(); end if;
 if op='register' then
   -- Reject a saturated global window before allocating rows for another network.
   select ceil(extract(epoch from hits[1]+interval '1 hour'-clock_timestamp()))::int
   into wait_for from iti.budgets where k='reg-global' and cardinality(hits)>=100;
   if wait_for>0 then
     perform iti.report('register_limited');
     return jsonb_build_object('retry',wait_for);
   end if;
   -- Lock short to long, then global. Check all exhausted windows for accurate Retry-After.
   n:=iti.budget('reg-m'||net,3,60,false);
   wait_for:=greatest(0,-n,-iti.budget('reg-h'||net,10,3600,false),-iti.budget('reg-d'||net,20,86400,false));
   if wait_for=0 then
     wait_for:=greatest(0,-iti.budget('reg-global',100,3600));
     if wait_for=0 then
       perform iti.budget('reg-m'||net,3,60);
       perform iti.budget('reg-h'||net,10,3600);
       perform iti.budget('reg-d'||net,20,86400);
       return '{"allowed":true}';
     end if;
   end if;
 elsif op='login' then
   n:=iti.budget('login-m'||net,24,60);
   if n>=0 then n:=iti.budget('login-q'||net,100,900); end if;
   if n>=0 then n:=iti.budget('login-u'||acct,12,60); end if;
   if n>=0 then
     tries:=n;
     nf:=iti.budget('fail-n'||net,100,300,false);
     f:=iti.budget('fail-u'||acct,80,300,false);
     select coalesce((select greatest(1,ceil(extract(epoch from expires-now()))::int)
       from iti.budgets where k='cool'||pair and expires>now()),0) into wait_for;
     if wait_for=0 then
       return jsonb_build_object('challenge',tries>5 or f<0 or f>=3 or nf<0 or nf>=10);
     end if;
   else wait_for:=-n;
   end if;
 elsif op='failure' then
   perform iti.budget('fail-n'||net,100,300);
   f:=iti.budget('fail-u'||acct,80,300);
   n:=iti.budget('fail-p'||pair,30,300);
   perform iti.report('login_failed');
   if n between 1 and 2 then return jsonb_build_object('challenge',f>=3 or f<0); end if;
   wait_for:=case n when 3 then 3 when 4 then 10 when 5 then 30 when 6 then 60 else 120 end;
   insert into iti.budgets values('cool'||pair,array[now()],now()+make_interval(secs=>wait_for))
     on conflict(k) do update set hits=excluded.hits,expires=greatest(iti.budgets.expires,excluded.expires);
 elsif op='captcha_failure' then
   perform iti.report('verification_failed');
   return '{}';
 elsif op='claim' then
   if coalesce(args->>'proof','')!~'^[a-f0-9]{64}$' then return '{}'; end if;
   insert into iti.proofs(proof,expires,login,alias)
   values(args->>'proof',now()+interval '6 minutes',
     case when args->>'signup'='true' then args->>'login' end,
     case when args->>'signup'='true' then args->>'email' end)
   on conflict do nothing returning ticket into grant_id;
   if grant_id is null then perform iti.report('verification_reused'); end if;
   return jsonb_build_object('ticket',grant_id);
 elsif op='approve' then
   u:=auth.uid(); sid:=(auth.jwt()->>'session_id')::uuid;
   if not exists(select from auth.sessions s join auth.users a on a.id=s.user_id
     where s.id=sid and s.user_id=u and a.raw_app_meta_data->>'iti_handle'=args->>'login'
       and a.raw_app_meta_data->>'provider'='email' and a.deleted_at is null and (a.banned_until is null or a.banned_until<now()))
     or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='password')
   then raise exception 'access denied' using errcode='42501'; end if;
   insert into iti.approved_sessions values(sid,u) on conflict do nothing;
   delete from iti.budgets where k in ('fail-u'||acct,'fail-p'||pair,'cool'||pair);
   return '{"approved":true}';
 else raise exception 'unknown operation';
 end if;
 perform iti.report(op||'_limited');
 return jsonb_build_object('retry',wait_for);
end $$;
revoke all on function public.iti_auth_gate from public,anon,authenticated,service_role;
grant execute on function public.iti_auth_gate to anon,authenticated;

create function public.iti_redeem(cap text,ticket uuid,login text,email text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from iti.guard where digest=sha256(convert_to(cap,'UTF8'))) then return false; end if;
 update iti.proofs p set redeemed=true where p.ticket=$2 and p.login=$3 and p.alias=$4
   and p.expires>now()+interval '5 minutes' and not p.redeemed;
 return found;
end $$;
revoke all on function public.iti_redeem from public,anon,authenticated,service_role;
grant execute on function public.iti_redeem to service_role;
revoke all on all functions in schema iti from public,anon;
commit;
