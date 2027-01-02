begin;
-- Private bounded presence; never accept a client duration or timestamp.
create table iti.activity(
 player uuid primary key references iti.profiles(id) on delete cascade,
 token uuid not null, seen timestamptz not null, game uuid,
 session_ms bigint not null default 0, longest_ms bigint not null default 0,
 play_ms bigint not null default 0
);
alter table iti.activity enable row level security;
revoke all on iti.activity from public,anon,authenticated,service_role;
alter table iti.rooms add column record_started timestamptz, add column record_ended timestamptz;
alter table iti.ledger add column duration_seconds integer check(duration_seconds>=0), add column player_count integer check(player_count between 2 and 13);
create function iti.record_clock() returns trigger language plpgsql set search_path='' as $$
begin
 if new.body->>'phase' not in ('lobby','results','closed') and
 (old.body->>'phase'='lobby' or old.body->>'gameId' is distinct from new.body->>'gameId') then
   new.record_started:=clock_timestamp();new.record_ended:=null;
 end if;
 if new.body->>'phase'='results' and old.body->>'phase'<>'results' and old.record_started is not null then
   new.record_ended:=clock_timestamp();
   update iti.ledger set duration_seconds=greatest(0,floor(extract(epoch from new.record_ended-old.record_started)))::int,
     player_count=jsonb_array_length(new.body->'players') where game=(new.body->>'gameId')::uuid;
 end if;
 return new;
end $$;
create trigger record_clock before update of body on iti.rooms for each row execute function iti.record_clock();
create function iti.observe_activity(u uuid, token_text text) returns void language plpgsql set search_path='' as $$
declare a iti.activity; stamp timestamptz; g uuid; elapsed bigint:=0; session_add bigint:=0; session_total bigint:=0; play_add bigint:=0; finished_at timestamptz;
begin
 if token_text is null or token_text !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or
 not exists(select from iti.profiles p where p.id=u and p.handle not in ('test','test2')) then return; end if;
 -- A stalled game stops earning time after two minutes with no committed game update.
 select (r.body->>'gameId')::uuid into g from iti.seats s join iti.rooms r on r.id=s.room
 where s.player=u and r.body->>'phase' in ('memory','draw','held','peek') and r.touched>clock_timestamp()-interval '2 minutes'
 and not exists(select from iti.seats other join iti.profiles p on p.id=other.player where other.room=r.id and p.handle in ('test','test2'));
 stamp:=clock_timestamp();
 insert into iti.activity(player,token,seen,game) values(u,token_text::uuid,stamp,g) on conflict(player) do nothing;
 select * into a from iti.activity where player=u for update;
 stamp:=clock_timestamp();
 elapsed:=greatest(0,floor(extract(epoch from stamp-a.seen)*1000))::bigint;
 if elapsed<=75000 and a.token=token_text::uuid then session_add:=elapsed; end if;
 session_total:=case when elapsed<=75000 then a.session_ms+session_add else 0 end;
 if a.game is not null and elapsed<=30000 and session_add>0 then
   if a.game=g then play_add:=session_add;
   else
     select r.record_ended into finished_at from iti.seats s join iti.rooms r on r.id=s.room
     where s.player=u and r.body->>'gameId'=a.game::text and r.body->>'phase'='results';
     if finished_at is not null then play_add:=least(session_add,greatest(0,floor(extract(epoch from finished_at-a.seen)*1000))::bigint);end if;
   end if;
 end if;
 update iti.activity set token=token_text::uuid,seen=stamp,game=g,session_ms=session_total,
 longest_ms=greatest(a.longest_ms,session_total),
 play_ms=a.play_ms+play_add
 where player=u;
end $$;
create function iti.performance(v uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
 'playSeconds',coalesce((select play_ms/1000 from iti.activity where player=v),0),
 'longestSession',coalesce((select longest_ms/1000 from iti.activity where player=v),0),
 'fastestGame',(select min(duration_seconds) from iti.ledger where player=v),
 'fastestWin',(select min(duration_seconds) from iti.ledger where player=v and place=1),
 'fastestWinPlayers',(select player_count from iti.ledger where player=v and place=1 and duration_seconds is not null order by duration_seconds,ended limit 1),
 'longestGame',(select max(duration_seconds) from iti.ledger where player=v),
 'bestMatch',coalesce((select max(max_match) from iti.ledger where player=v),0),
 'lowestWin',(select min(score) from iti.ledger where player=v and place=1),
 'bestStreak',coalesce((select longest from iti.stats where id=v),0))
$$;
revoke all on function iti.observe_activity(uuid,text),iti.record_clock(),iti.performance(uuid) from public,anon,authenticated,service_role;

create or replace function public.iti_api(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); res jsonb; n int; net text:=args->>'network';
 invited uuid:=(args->>'invitedRoom')::uuid;
begin
 if op='activity' then
   if not exists(select from auth.sessions s join auth.users a on a.id=s.user_id where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=u and a.deleted_at is null and (a.banned_until is null or a.banned_until<now())) then raise exception 'access denied' using errcode='42501';end if;
   if iti.throttle('activity-'||u,6) then perform iti.observe_activity(u,args->>'activityToken');end if;
   return '{"ok":true}';
 end if;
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
 if not (res ? 'error' or res ? 'retry') and op in ('home','read','commit','create') then perform iti.observe_activity(u,args->>'activityToken');end if;
 if op in ('home','profile') and res ? 'me' then
   return res||jsonb_build_object('tutorialEligible',not exists(select from iti.tutorial_progress where player=u)
      and not exists(select from iti.ledger where player=u)
      and not exists(select from iti.seats where player=u));
 end if;
 if op='stats' and res ? 'stats' then
   -- All leaderboard categories share this result. Leave private stats intact.
   return jsonb_build_object('stats',coalesce((select jsonb_agg(case when x->>'id'=u::text then x||iti.performance(u) else x end) from jsonb_array_elements(jsonb_path_query_array(res->'stats','$[*] ? (@.handle != "test" && @.handle != "test2")')) x),'[]'::jsonb));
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
create or replace function public.iti_player_card(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); res jsonb; picture text;
begin
 -- Use the normal missing-player path, including its throttle. Self reads
 -- still power private Collection inspection and achievements.
 if op='get' and lower(trim(args->>'handle')) in ('test','test2') and not exists(select from iti.profiles where id=u and handle=lower(trim(args->>'handle'))) then
   args:=args||'{"handle":""}'::jsonb;
 end if;
 res:=iti.iti_player_card(cap,op,args);
 if res ? 'playerCard' then
   select avatar into picture from iti.profiles where id=(res#>>'{playerCard,id}')::uuid;
   res:=jsonb_set(res,'{playerCard,avatar}',to_jsonb(coalesce(picture,'')));
   res:=jsonb_set(res,'{playerCard,stats}',(res#>'{playerCard,stats}')||iti.performance((res#>>'{playerCard,id}')::uuid));
 end if;
 return res;
end $$;
create or replace function public.iti_social(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); h text:=lower(trim(args->>'handle')); n int; res jsonb;
begin
 if iti.practice_only(u) then
   if op='list' then return '{"friends":[],"invites":[]}'; end if;
   return '{"error":"Friends are unavailable in Private Test."}';
 end if;
 if h in ('test','test2') then args:=args||'{"handle":""}'::jsonb; end if;
 if op='request' then
   -- Bound every attempt, but don't consume the distinct-recipient quota
   -- on repeated taps for the same person. Lock in a consistent order.
   n:=iti.budget('request-attempt:'||u,30,60);
   if n>=0 then n:=iti.budget('request'||u,15,60,false); end if;
   if n<0 then
     perform iti.report('request_limited',u);
     return jsonb_build_object('error','Too many friend requests. Try again in '||(-n)||' seconds.','retry',-n);
   end if;
   n:=iti.budget('request'||u||h,1,300);
   if n<0 then
     return jsonb_build_object('error','You recently requested this player. You can still add other friends.','retry',-n);
   end if;
   perform iti.budget('request'||u,15,60);
 elsif op='invite' then
   n:=iti.budget(op||u,12,60);
   if n>=0 then n:=iti.budget(op||u||h,1,60); end if;
   if n<0 then
     perform iti.report(op||'_limited',u);
     return jsonb_build_object('error','Please wait before sending another invitation.','retry',-n);
   end if;
   if op='invite' and exists(select from iti.invites i join iti.profiles p on p.id=i.recipient
      join iti.seats s on s.room=i.room and s.player=u where p.handle=h and i.expires>now())
     then return '{"error":"An invitation is already pending."}'; end if;
 end if;
 res:=iti.iti_social(cap,op,args);
 if res ? 'error' then return res; end if;
 -- Hide any pre-existing relationships without deleting user data.
 return res || jsonb_build_object(
   'friends',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) || case when x->>'status'='friend' then coalesce((select jsonb_build_object('sessionSeconds',a.session_ms/1000,'playing',a.game is not null and exists(select from iti.seats ss join iti.rooms rr on rr.id=ss.room where ss.player=a.player and rr.body->>'gameId'=a.game::text and rr.body->>'phase' in ('memory','draw','held','peek')),'online',a.seen>clock_timestamp()-interval '75 seconds') from iti.activity a where a.player=p.id and a.seen>clock_timestamp()-interval '75 seconds'),'{}'::jsonb) else '{}'::jsonb end order by ord) from jsonb_array_elements(res->'friends') with ordinality a(x,ord) left join iti.profiles p on p.id=(x->>'id')::uuid where x->>'handle' not in ('test','test2')),'[]'::jsonb),
   'invites',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) order by ord) from jsonb_array_elements(res->'invites') with ordinality a(x,ord) left join iti.profiles p on p.handle=x->>'handle' where x->>'handle' not in ('test','test2')),'[]'::jsonb));

end $$;
create or replace function iti.badges_for(v uuid, wins bigint, games bigint, longest bigint, zeros bigint)
 returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(k),'[]'::jsonb) from (values
   ('first_win',coalesce(wins,0)>=1),
   ('triple_match',exists(select 1 from iti.ledger where player=v and max_match>=3)),
   ('perfect_knock',exists(select 1 from iti.ledger where player=v and knock='safe' and score=0)),
   ('five_streak',coalesce(longest,0)>=5),
   ('ghost_hand',coalesce(zeros,0)>=1),
   ('king_chain',exists(select 1 from iti.ledger where player=v and king_chain>=3)),
   ('survivor',exists(select 1 from iti.ledger where player=v and place=1 and penalties>=6)),
   ('veteran',coalesce(games,0)>=25),
   ('speed_demon',exists(select 1 from iti.ledger where player=v and place=1 and duration_seconds<180)),
   ('lightning',exists(select 1 from iti.ledger where player=v and place=1 and duration_seconds<120)),
   ('four_match',exists(select 1 from iti.ledger where player=v and max_match>=4)),
   ('untouchable',exists(select 1 from iti.ledger where player=v and place=1 and penalties=0 and duration_seconds is not null)),
   ('knock_win',exists(select 1 from iti.ledger where player=v and place=1 and knock='safe')),
   ('comeback',exists(select 1 from iti.ledger where player=v and place=1 and penalties>=4)),
   ('marathon',exists(select 1 from iti.ledger where player=v group by series having count(*)>=10 and bool_or(last_game))),
   ('loyal_5',coalesce((select play_ms from iti.activity where player=v),0)>=18000000),
   ('loyal_10',coalesce((select play_ms from iti.activity where player=v),0)>=36000000),
   ('loyal_25',coalesce((select play_ms from iti.activity where player=v),0)>=90000000),
   ('loyal_50',coalesce((select play_ms from iti.activity where player=v),0)>=180000000),
   ('loyal_100',coalesce((select play_ms from iti.activity where player=v),0)>=360000000),
   ('loyal_250',coalesce((select play_ms from iti.activity where player=v),0)>=900000000)) as b(k,earned) where earned;
$$;
revoke all on function iti.badges_for(uuid,bigint,bigint,bigint,bigint) from public,anon,authenticated;
commit;
