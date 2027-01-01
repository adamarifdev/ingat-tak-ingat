begin;
-- Server-controlled upload tickets; no client writes to profiles or storage.
create table iti.avatar_pending(player uuid primary key references iti.profiles(id) on delete cascade,ticket uuid not null,expires timestamptz not null);
alter table iti.avatar_pending enable row level security;
revoke all on iti.avatar_pending from public,anon,authenticated,service_role;
create function public.iti_avatar(cap text,op text,ticket uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); previous text; next_picture text; t uuid; n integer;
begin
 if not exists(select from auth.sessions s join auth.users a on a.id=s.user_id where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=u and a.deleted_at is null and (a.banned_until is null or a.banned_until<now())) then raise exception 'access denied' using errcode='42501';end if;
 select avatar into previous from iti.profiles where id=u and handle is not null for update;
 if not found then return '{"error":"Create your profile first."}';end if;
 if exists(select from iti.seats where player=u) then return '{"error":"Leave your party before changing your photo."}';end if;
 if op='reserve' then
   n:=iti.budget('avatar-upload:'||u,1,300);
   if n<0 then return jsonb_build_object('error','You can change your photo once every 5 minutes.','retry',-n);end if;
   t:=gen_random_uuid();
   insert into iti.avatar_pending(player,ticket,expires) values(u,t,clock_timestamp()+interval '2 minutes')
     on conflict(player) do update set ticket=excluded.ticket,expires=excluded.expires;
   return jsonb_build_object('player',u,'ticket',t);
 elsif op='commit' then
   delete from iti.avatar_pending a where a.player=u and a.ticket=iti_avatar.ticket and a.expires>clock_timestamp();
   if not found then return '{"error":"Upload expired. Try again."}';end if;
   next_picture:=u::text||'/'||ticket::text||'.webp';
 elsif op='remove' then
   if iti.budget('avatar-remove:'||u,10,60)<0 then return '{"error":"Please try again shortly."}';end if;
   delete from iti.avatar_pending where player=u;
   next_picture:='';
 else return '{"error":"Invalid photo action."}';
 end if;
 update iti.profiles set avatar=next_picture where id=u;
 return jsonb_build_object('avatar',next_picture,'previous',previous,'player',u);
end $$;
revoke all on function public.iti_avatar(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.iti_avatar(text,text,uuid) to authenticated;
create or replace function public.iti_player_card(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); res jsonb; picture text;
begin
 -- Use the normal missing-player path, including its throttle. Self reads
 -- still power private Collection inspection and achievements.
 if op='get' and lower(trim(args->>'handle'))='test' and not iti.practice_only(u) then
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
   'friends',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) order by ord) from jsonb_array_elements(res->'friends') with ordinality a(x,ord) left join iti.profiles p on p.id=(x->>'id')::uuid where x->>'handle'<>'test'),'[]'::jsonb),
   'invites',coalesce((select jsonb_agg(x||jsonb_build_object('avatar',coalesce(p.avatar,'')) order by ord) from jsonb_array_elements(res->'invites') with ordinality a(x,ord) left join iti.profiles p on p.handle=x->>'handle' where x->>'handle'<>'test'),'[]'::jsonb));

end $$;
commit;
