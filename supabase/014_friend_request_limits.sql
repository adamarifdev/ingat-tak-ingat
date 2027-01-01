begin;
create or replace function public.iti_social(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); h text:=lower(trim(args->>'handle')); n int; res jsonb;
begin
 if iti.practice_only(u) then
   if op='list' then return '{"friends":[],"invites":[]}'; end if;
   return '{"error":"Friends are unavailable in Private Test."}';
 end if;
 if h='test' then args:=args||'{"handle":""}'::jsonb; end if;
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
   'friends',jsonb_path_query_array(res->'friends','$[*] ? (@.handle != "test")'),
   'invites',jsonb_path_query_array(res->'invites','$[*] ? (@.handle != "test")'));

end $$;
commit;
