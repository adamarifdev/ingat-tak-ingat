begin;
create or replace function iti.practice_only(player_id uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from iti.profiles where id=player_id and handle in ('test','test2'))
$$;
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
   'friends',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) order by ord) from jsonb_array_elements(res->'friends') with ordinality a(x,ord) left join iti.profiles p on p.id=(x->>'id')::uuid where x->>'handle' not in ('test','test2')),'[]'::jsonb),
   'invites',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) order by ord) from jsonb_array_elements(res->'invites') with ordinality a(x,ord) left join iti.profiles p on p.handle=x->>'handle' where x->>'handle' not in ('test','test2')),'[]'::jsonb));

end $$;

commit;
