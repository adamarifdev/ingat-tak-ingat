begin;
-- Only accepted friends receive a server-observed timestamp. Keep live presence unchanged.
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
   'friends',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) || case when x->>'status'='friend' then jsonb_build_object('lastOnlineAt',floor(extract(epoch from greatest((select seen from iti.activity where player=p.id),(select seen from iti.social_seen where player=p.id)))*1000)::bigint) || coalesce((select jsonb_build_object('sessionSeconds',a.session_ms/1000,'playing',a.game is not null and exists(select from iti.seats ss join iti.rooms rr on rr.id=ss.room where ss.player=a.player and rr.body->>'gameId'=a.game::text and rr.body->>'phase' in ('memory','draw','held','peek')),'online',a.seen>clock_timestamp()-interval '75 seconds') from iti.activity a where a.player=p.id and a.seen>clock_timestamp()-interval '75 seconds'),'{}'::jsonb) else '{}'::jsonb end order by ord) from jsonb_array_elements(res->'friends') with ordinality a(x,ord) left join iti.profiles p on p.id=(x->>'id')::uuid where x->>'handle' not in ('test','test2')),'[]'::jsonb),
   'invites',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) order by ord) from jsonb_array_elements(res->'invites') with ordinality a(x,ord) left join iti.profiles p on p.handle=x->>'handle' where x->>'handle' not in ('test','test2')),'[]'::jsonb));

end $$;
commit;
