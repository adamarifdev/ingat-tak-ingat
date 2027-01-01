begin;
-- The handle belongs to the authenticated profile and cannot be renamed.
create function iti.practice_only(player_id uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from iti.profiles where id=player_id and handle='test')
$$;
revoke all on function iti.practice_only(uuid) from public,anon,authenticated,service_role;

create or replace function public.iti_player_card(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap);
begin
 -- Use the normal missing-player path, including its throttle. Self reads
 -- still power private Collection inspection and achievements.
 if op='get' and lower(trim(args->>'handle'))='test' and not iti.practice_only(u) then
   args:=args||'{"handle":""}'::jsonb;
 end if;
 return iti.iti_player_card(cap,op,args);
end $$;

create or replace function public.iti_social(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); h text:=lower(trim(args->>'handle')); n int; res jsonb;
begin
 if iti.practice_only(u) then
   if op='list' then return '{"friends":[],"invites":[]}'; end if;
   return '{"error":"Friends are unavailable in Private Test."}';
 end if;
 if h='test' then args:=args||'{"handle":""}'::jsonb; end if;
 if op in ('request','invite') then
   n:=iti.budget(op||u,case op when 'request' then 6 else 12 end,60);
   if n>=0 then n:=iti.budget(op||u||h,1,case op when 'request' then 300 else 60 end); end if;
   if n<0 then
     perform iti.report(op||'_limited',u);
     return jsonb_build_object('error','Please wait before sending another request.','retry',-n);
   end if;
   if op='invite' and exists(select from iti.invites i join iti.profiles p on p.id=i.recipient
      join iti.seats s on s.room=i.room and s.player=u where p.handle=h and i.expires>now())
     then return '{"error":"An invitation is already pending."}'; end if;
 end if;
 res:=iti.iti_social(cap,op,args);
 if res ? 'error' then return res; end if;
 -- Hide any pre-existing relationships without deleting user data.
 return res || jsonb_build_object(
   'friends',jsonb_path_query_array(res->'friends','$[*] ? (@.handle != "test")'),
   'invites',jsonb_path_query_array(res->'invites','$[*] ? (@.handle != "test")'));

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
 if op in ('create','join') then
   -- Reclaim long abandoned rooms only if every seat has been absent for a week.
   -- Expiry never writes an outcome or touches the ledger.
   delete from iti.rooms r where r.expires is null and not exists(
     select from iti.seats s where s.room=r.id and s.seen>now()-interval '7 days');
   delete from public.iti_changes c where not exists(select from iti.rooms where id=c.room);
 end if;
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

-- CREATE OR REPLACE preserves the restricted grants from migration 009.
commit;
