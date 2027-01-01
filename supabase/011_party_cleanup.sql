begin;
alter table iti.rooms add column touched timestamptz not null default now();
-- Existing rooms receive a conservative grace period on migration.
update iti.rooms set expires=clock_timestamp()+interval '24 hours' where body->>'phase'='lobby';
create function iti.room_touched() returns trigger language plpgsql set search_path='' as $$
begin new.touched:=clock_timestamp();return new;end $$;
create trigger room_touched before update of body on iti.rooms for each row execute function iti.room_touched();
create function iti.inactive_room(r iti.rooms) returns boolean language sql volatile set search_path='' as $$
 select case when not exists(select from iti.seats s where s.room=r.id)
   then r.touched<=clock_timestamp()-interval '5 minutes'
   else greatest(r.touched,(select max(s.seen) from iti.seats s where s.room=r.id))<=clock_timestamp()-
    case r.body->>'phase' when 'lobby' then interval '30 minutes' when 'results' then interval '15 minutes' else interval '2 hours' end
 end
$$;
create function iti.cleanup_parties() returns integer language plpgsql security definer set search_path='' as $$
declare candidate iti.rooms; n integer:=0;
begin
 if not pg_try_advisory_xact_lock(7943812) then return 0;end if;
 for candidate in select r.* from iti.rooms r where iti.inactive_room(r) order by r.touched limit 200 for update skip locked loop
   -- All game reads, joins and commits take the same room lock before writing presence.
   if iti.inactive_room(candidate) then
      delete from iti.rooms where id=candidate.id;
      delete from public.iti_changes where room=candidate.id;
      n:=n+1;
   end if;
 end loop;
 delete from public.iti_changes c where not exists(select from iti.rooms where id=c.room);
 return n;
end $$;
revoke all on function iti.room_touched(),iti.inactive_room(iti.rooms),iti.cleanup_parties() from public,anon,authenticated,service_role;
create or replace function iti.iti_api(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); p iti.profiles; r iti.rooms; b jsonb; m jsonb; live jsonb; 
begin
 if u is null or not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
 or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id
 where s.user_id=u and s.id=(auth.jwt()->>'session_id')::uuid and a.raw_app_meta_data->>'provider'='email' and a.raw_app_meta_data->>'iti_handle' ~ '^[a-z0-9_]{3,20}$'
 and (a.banned_until is null or a.banned_until<now()) and a.deleted_at is null)
 or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='password')
 then raise exception 'access denied' using errcode='42501';end if;
 if not iti.throttle('api-'||u,180) then return '{"error":"Too many actions. Wait one minute."}'; end if;
 if op='home' then
 insert into iti.profiles(id,handle,name)
 select u,raw_app_meta_data->>'iti_handle',raw_app_meta_data->>'iti_handle' from auth.users where id=u on conflict(id) do nothing;
 end if;
 select * into p from iti.profiles where id=u;
 if op='profile' then
 if args->>'handle' !~ '^[a-z0-9_]{3,20}$' or length(trim(args->>'name')) not between 1 and 30
 then return '{"error":"Choose a valid username and display name."}';end if;
 if args->>'handle' is distinct from p.handle then return '{"error":"Login usernames are permanent."}';end if;
 update iti.profiles set name=trim(args->>'name') where id=u returning * into p;
 end if;
 if op='home' or op='profile' then
 perform from iti.rooms t join iti.seats s on s.room=t.id where s.player=u for update of t;
 update iti.seats set seen=clock_timestamp() where player=u and seen<clock_timestamp()-interval '8 seconds';
 update iti.rooms t set expires=clock_timestamp()+interval '24 hours' where t.body->>'phase'='lobby' and t.expires<clock_timestamp()+interval '23 hours' and exists(select from iti.seats s where s.room=t.id and s.player=u);
 return jsonb_build_object('me',to_jsonb(p)-'google','active',(select room from iti.seats s join iti.rooms t on t.id=s.room where player=u));
 end if;
 if p.handle is null then return '{"error":"Choose your username first."}';end if;
 if op='stats' then return jsonb_build_object('stats',(select jsonb_agg(st) from iti.stats st));end if;
 if op='history' then return jsonb_build_object('history',coalesce((select jsonb_agg(t) from
 (select * from iti.ledger where player=u order by ended desc limit 50 offset greatest(0,(args->>'offset')::int)) t),'[]'));end if;
 if op in ('create','join') then
 if not iti.throttle('party-'||u,8) or not iti.throttle('network-'||(args->>'network'),40)
 then return '{"error":"Too many attempts. Try again in a minute."}';end if;
 -- Cleanup is performed only by the locked inactivity sweep.
 if exists(select from iti.seats where player=u) then return '{"error":"You are already in a party."}';end if;
 end if;
 if op='create' then
 insert into iti.rooms(code,body,expires) values(args->>'code',args->'body',now()+interval '24 hours') returning * into r;
 insert into iti.seats(player,room) values(u,r.id);
 insert into public.iti_changes values(r.id,1);
 elsif op='join' then
 select * into r from iti.rooms where code=args->>'code' and body->>'phase'='lobby' for update;
 if r.id is null then return '{"error":"Party unavailable."}';end if;
 elsif op='read' then
 select t.* into r from iti.rooms t join iti.seats s on s.room=t.id where s.player=u for update of t;
 if r.id is not null then
   update iti.seats set seen=clock_timestamp() where player=u and room=r.id and seen<clock_timestamp()-interval '8 seconds';
   if r.body->>'phase'='lobby' and r.expires<clock_timestamp()+interval '23 hours' then
      update iti.rooms set expires=clock_timestamp()+interval '24 hours' where id=r.id returning * into r;
   end if;
 end if;
 elsif op='commit' then
 select * into r from iti.rooms where id=(args->>'room')::uuid for update;
 if r.version is distinct from (args->>'version')::int or r.id is null then return '{"retry":true}';end if;
 if not exists(select from iti.seats where room=r.id and player=u) and
 not (args->>'action'='join' and r.body->>'phase'='lobby' and r.code=args->>'code') then raise exception 'not seated';end if;
 update iti.seats set seen=clock_timestamp() where room=r.id and player=u;
 b:=args->'body';
 if b->>'phase'='results' and r.body->>'phase'<>'results' then
 for m in select * from jsonb_array_elements(b->'outcome') loop
 insert into iti.ledger(game,player,series,n,last_game,score,place,total,set_place,zero,knock,hits,misses,punished,dare)
 values((b->>'gameId')::uuid,(m->>'id')::uuid,(b->>'setId')::uuid,(b->>'game')::int,
 (b->>'game')::int=(b#>>'{settings,games}')::int,(m->>'score')::int,(m->>'place')::int,(m->>'total')::int,
 (m->>'setPlace')::int,(m->>'zero')::boolean,m->>'knock',(m->>'hits')::int,(m->>'misses')::int,
 (m->>'punished')::boolean,b->>'dare');
 end loop;
 end if;
 if b->>'phase'='closed' then
 delete from iti.rooms where id=r.id;
 update public.iti_changes set version=version+1 where room=r.id;
 return '{"left":true}';
 end if;
 delete from iti.seats where room=r.id and player not in (select (x->>'id')::uuid from jsonb_array_elements(b->'players') x);
 if args->>'action'='join' then insert into iti.seats(player,room) values(u,r.id);end if;
 update iti.rooms set body=b,version=version+1,expires=case when b->>'phase'='lobby' then now()+interval '24 hours' else null end
 where id=r.id returning * into r;
 update public.iti_changes set version=r.version where room=r.id;
 if not exists(select from iti.seats where player=u and room=r.id) then return '{"left":true}';end if;
 else raise exception 'unknown operation';end if;
 if r.id is null then return '{"left":true}';end if;
 select jsonb_agg(player) into live from iti.seats where room=r.id and seen>now()-interval '30 seconds';
 return jsonb_build_object('actor',u,'profile',to_jsonb(p)-'google','room',r.id,'version',r.version,'code',r.code,'body',r.body,'live',live);
end $$;

create or replace function public.iti_api(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); res jsonb; n int; net text:=args->>'network';
 invited uuid:=(args->>'invitedRoom')::uuid;
begin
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
