begin;
create table iti.tutorial_progress(player uuid primary key references iti.profiles(id) on delete cascade,status text not null check(status in ('skipped','completed','played')));
alter table iti.tutorial_progress enable row level security;
revoke all on iti.tutorial_progress from public,anon,authenticated,service_role;
create function iti.remember_played() returns trigger language plpgsql set search_path='' as $$
begin
 if new.body->>'phase'='memory' and (old.body->>'phase' is distinct from 'memory' or old.body->>'gameId' is distinct from new.body->>'gameId') then
   insert into iti.tutorial_progress(player,status) select s.player,'played' from iti.seats s where s.room=new.id on conflict do nothing;
 end if;
 return new;
end $$;
create trigger remember_played after update of body on iti.rooms for each row execute function iti.remember_played();
revoke all on function iti.remember_played() from public,anon,authenticated,service_role;
insert into iti.tutorial_progress(player,status) select distinct s.player,'played' from iti.seats s join iti.rooms r on r.id=s.room where r.body->>'phase' not in ('lobby','closed') on conflict do nothing;
create or replace function public.iti_api(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); res jsonb; n int; net text:=args->>'network';
 invited uuid:=(args->>'invitedRoom')::uuid;
begin
 if op='tutorial' then
   if args->>'status' not in ('completed','skipped') or args->>'status' is null then return '{"error":"Invalid tutorial status."}';end if;
   if not exists(select from iti.profiles where id=u) then return '{"error":"Player unavailable."}';end if;
   if not exists(select from auth.sessions s join auth.users a on a.id=s.user_id where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=u and a.deleted_at is null and (a.banned_until is null or a.banned_until<now())) then raise exception 'access denied' using errcode='42501';end if;
   if not iti.throttle('tutorial-'||u,8) then return '{"error":"Too many attempts. Try again shortly."}';end if;
   insert into iti.tutorial_progress(player,status) values(u,args->>'status')
      on conflict(player) do update set status=case when iti.tutorial_progress.status='completed' or excluded.status='completed' then 'completed' else iti.tutorial_progress.status end;
   return '{"tutorialSaved":true}';
 end if;
 -- Cover older clients, typed codes, invite links and the join commit.
 if (op in ('create','join') or (op='commit' and args->>'action'='join')) and iti.practice_only(u) then
   return '{"error":"This account can only play Private Test."}';
 end if;
 if op='profile' and exists(select from iti.profiles where id<>u and handle=lower(trim(args->>'name')))
   then return '{"error":"Choose a display name different from another username."}'; end if;
 if op in ('home','create','join') then perform iti.sweep(); end if;
 if op='join' then
   n:=iti.budget('miss-u'||u,5,300,false);
   if n>=0 then n:=iti.budget('miss-n'||net,20,300,false); end if;
   if n<0 then
     perform iti.report('party_limited',u);
     return jsonb_build_object('error','Too many unsuccessful joins. Try again later.','retry',-n);
   end if;
 end if;
 if op='commit' and args->>'action'='join' and invited is not null then
   perform from iti.rooms where id=invited for update;
   if invited is distinct from (args->>'room')::uuid or not iti.valid_invite(u,invited)
     then return '{"error":"This invitation has expired."}'; end if;
 end if;
 res:=iti.iti_api(cap,op,args);
 if op in ('home','profile') and res ? 'me' then
   return res||jsonb_build_object('tutorialEligible',not exists(select from iti.tutorial_progress where player=u)
      and not exists(select from iti.ledger where player=u)
      and not exists(select from iti.seats where player=u));
 end if;
 if op='stats' and res ? 'stats' then
   -- All leaderboard categories share this result. Leave private stats intact.
   return jsonb_build_object('stats',jsonb_path_query_array(res->'stats','$[*] ? (@.handle != "test")'));
 end if;
 if op='join' then
   if res ? 'error' or (invited is not null and
       (invited is distinct from (res->>'room')::uuid or not iti.valid_invite(u,invited))) then
     perform iti.budget('miss-u'||u,5,300);
     perform iti.budget('miss-n'||net,20,300);
     perform iti.report('join_failed',u);
     if invited is not null then return '{"error":"This invitation has expired."}'; end if;
   end if;
 elsif op='commit' and not (res ? 'retry' or res ? 'error') then
   if args->>'action'='join' then delete from iti.invites where recipient=u; end if;
   if args->>'action' in ('remove','leave','start') then
     delete from iti.invites i where i.room=(args->>'room')::uuid and
       (args->>'action'='start' or not exists(select from iti.seats where room=i.room and player=i.sender));
   end if;
 end if;
 return res;
end $$;



commit;
