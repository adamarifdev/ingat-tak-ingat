begin;
-- Allow only @test to use online parties. Preserve all other access checks.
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
 if (op in ('create','join') or (op='commit' and args->>'action'='join')) and exists(select from iti.profiles where id=u and handle='test2') then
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
   return jsonb_build_object('stats',jsonb_path_query_array(res->'stats','$[*] ? (@.handle != "test" && @.handle != "test2")'));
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

-- A test participant makes the whole game unranked. Check the locked room's
-- authoritative seats and immutable profile handles, never a client flag.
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
 if b->>'phase'='results' and r.body->>'phase'<>'results' and not exists (
   select from iti.seats s join iti.profiles p on p.id=s.player
   where s.room=r.id and p.handle='test'
 ) then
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
commit;
