begin;
create table iti.recovery_emails(
 player uuid primary key references auth.users(id) on delete cascade,
 email text unique, verified_at timestamptz, reset_until timestamptz,
 receipt uuid
);
create table iti.recovery_tokens(
 digest text primary key check(digest ~ '^[a-f0-9]{64}$'),
 player uuid not null references iti.recovery_emails(player) on delete cascade,
 purpose text not null check(purpose in ('verify','reset')),
 email text not null, expires timestamptz not null
);
create index recovery_tokens_expiry on iti.recovery_tokens(expires);
create index recovery_tokens_player on iti.recovery_tokens(player);
alter table iti.recovery_emails enable row level security;
alter table iti.recovery_tokens enable row level security;
revoke all on iti.recovery_emails,iti.recovery_tokens from public,anon,authenticated,service_role;

create function iti.recovery_guard(cap text) returns void language plpgsql set search_path='' as $$
begin
 if cap is null or not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8'))) then
  raise exception 'access denied' using errcode='42501';
 end if;
end $$;

create function public.iti_recovery(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid; addr text:=args->>'email'; tok text:=args->>'digest'; net text:=args->>'network'; ekey text:=args->>'emailKey';
 r iti.recovery_emails; t iti.recovery_tokens; n int;
begin
 perform iti.recovery_guard(cap);
 if op='status' or op='link' then
   u:=iti.require_session(cap);
   if not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=u and a.deleted_at is null and (a.banned_until is null or a.banned_until<now())) then raise exception 'access denied'; end if;
   if op='status' then
     select * into r from iti.recovery_emails where player=u;
     return jsonb_build_object('masked',case when r.email is not null then left(split_part(r.email,'@',1),1)||'***@'||split_part(r.email,'@',2) end);
   end if;
 end if;
 if coalesce(net,'') !~ '^[a-f0-9]{64}$' or coalesce(tok,'') !~ '^[a-f0-9]{64}$' then raise exception 'invalid recovery request'; end if;
 if op in ('link','request') then
   if addr is null or length(addr)>254 or addr<>lower(addr) or addr !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or coalesce(ekey,'') !~ '^[a-f0-9]{64}$' then return '{}';end if;
   -- Cap provider consumption at 60 messages/day across all addresses.
   n:=iti.budget('recovery-net-h'||net,5,3600);
   if n>=0 then n:=iti.budget('recovery-net-d'||net,15,86400);end if;
   if n>=0 then n:=iti.budget('recovery-email'||ekey,2,3600);end if;
   if n<0 then return '{}';end if;
   if op='request' then
      select player into u from iti.recovery_emails where email=addr and verified_at is not null;
      if u is null then return '{}';end if;
   else
      insert into iti.recovery_emails(player) values(u) on conflict do nothing;
   end if;
   select * into r from iti.recovery_emails where player=u for update;
   if r.reset_until>clock_timestamp() or (op='request' and (r.email is distinct from addr or r.verified_at is null)) then return '{}';end if;
   if op='link' and exists(select from iti.recovery_emails where email=addr and player<>u) then return '{}';end if;
   if iti.budget('recovery-global',60,86400)<0 then return '{}';end if;
   delete from iti.recovery_tokens where player=u and purpose=case op when 'link' then 'verify' else 'reset' end;
   delete from iti.recovery_tokens where expires<=clock_timestamp();
   insert into iti.recovery_tokens(digest,player,purpose,email,expires)
    values(tok,u,case op when 'link' then 'verify' else 'reset' end,addr,clock_timestamp()+interval '15 minutes');
   return jsonb_build_object('send',true);
 elsif op='verify' then
   if iti.budget('recovery-confirm'||net,10,300)<0 then return '{}';end if;
   select * into t from iti.recovery_tokens where digest=tok and purpose='verify' and expires>clock_timestamp();
   if t.player is null then return '{}';end if;
   select * into r from iti.recovery_emails where player=t.player for update;
   if r.reset_until>clock_timestamp() then return '{}';end if;
   delete from iti.recovery_tokens where digest=tok and purpose='verify' and expires>clock_timestamp();
   if not found then return '{}';end if;
   begin
     update iti.recovery_emails set email=t.email,verified_at=clock_timestamp() where player=t.player;
   exception when unique_violation then return '{}';end;
   delete from iti.recovery_tokens where player=t.player;
   return '{"verified":true}';
 end if;
 raise exception 'unknown recovery action';
end $$;
revoke all on function public.iti_recovery(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.iti_recovery(text,text,jsonb) to anon,authenticated;

-- Separate privileged RPCs reachable only by the existing server-only edge pattern.
create function public.iti_claim_reset(cap text,tok text,net text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t iti.recovery_tokens; r iti.recovery_emails; ticket uuid:=gen_random_uuid();
begin
 perform iti.recovery_guard(cap);
 if coalesce(tok,'') !~ '^[a-f0-9]{64}$' or coalesce(net,'') !~ '^[a-f0-9]{64}$' or iti.budget('recovery-reset'||net,10,300)<0 then return '{}';end if;
 select * into t from iti.recovery_tokens where digest=tok and purpose='reset' and expires>clock_timestamp();
 if t.player is null then return '{}';end if;
 select * into r from iti.recovery_emails where player=t.player for update;
 if r.reset_until>clock_timestamp() or r.email is distinct from t.email or r.verified_at is null then return '{}';end if;
 delete from iti.recovery_tokens where digest=tok and purpose='reset' and expires>clock_timestamp();
 if not found then return '{}';end if;
 delete from iti.recovery_tokens where player=t.player;
 update iti.recovery_emails set receipt=ticket,reset_until=clock_timestamp()+interval '5 minutes' where player=t.player;
 delete from iti.approved_sessions where player=t.player;
 delete from auth.sessions where user_id=t.player;
 return jsonb_build_object('player',t.player,'receipt',ticket);
end $$;
create function public.iti_finish_reset(cap text,who uuid,ticket uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform iti.recovery_guard(cap);
 perform from iti.recovery_emails where player=who and receipt=ticket for update;
 if not found then return false;end if;
 delete from iti.approved_sessions where player=who;
 delete from auth.sessions where user_id=who;
 delete from iti.recovery_tokens where player=who;
 update iti.recovery_emails set receipt=null,reset_until=null where player=who;
 return true;
end $$;
create function iti.block_reset_login() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from iti.recovery_emails where player=new.player and reset_until>clock_timestamp()) then raise exception 'password recovery in progress';end if;
 return new;
end $$;
create trigger block_reset_login before insert on iti.approved_sessions for each row execute function iti.block_reset_login();
revoke all on function iti.recovery_guard(text),iti.block_reset_login(),public.iti_claim_reset(text,text,text),public.iti_finish_reset(text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.iti_claim_reset(text,text,text),public.iti_finish_reset(text,uuid,uuid) to service_role;
commit;
