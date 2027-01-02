begin;
-- Only a timestamp and last request identifier per real account, not a reaction history.
create table iti.reaction_gate(
 player uuid primary key references iti.profiles(id) on delete cascade,
 sent_at timestamptz not null,
 request_id uuid not null
);
alter table iti.reaction_gate enable row level security;
revoke all on iti.reaction_gate from public,anon,authenticated,service_role;
-- Private broadcast topics are scoped to the exact game, not reusable room codes.
create function iti.reaction_listener(topic text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from iti.seats s join iti.rooms r on r.id=s.room
  join iti.approved_sessions a on a.player=s.player
  join auth.sessions t on t.id=a.sid and t.user_id=s.player
  join auth.users u on u.id=s.player
  where s.player=auth.uid() and a.sid=(auth.jwt()->>'session_id')::uuid
  and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
  and r.body->>'phase' in ('draw','held','peek','results')
  and topic='iti-react:'||r.id::text||':'||(r.body->>'gameId'))
$$;
revoke all on function iti.reaction_listener(text) from public,anon,authenticated,service_role;
grant execute on function iti.reaction_listener(text) to authenticated;
-- Clients can receive, but cannot publish. No INSERT policy is created.
create policy iti_reaction_receive on realtime.messages for select to authenticated
 using (extension='broadcast' and topic=(select realtime.topic()) and iti.reaction_listener((select realtime.topic())));
create function public.iti_react(cap text,room_id uuid,game_id uuid,kind text,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); stamp timestamptz; topic text;
begin
 if kind is null or kind not in ('l','c','w','n','a') or request_id is null
 then raise exception 'invalid reaction' using errcode='22023'; end if;
 topic:='iti-react:'||room_id::text||':'||game_id::text;
 if not iti.reaction_listener(topic) then
   raise exception 'access denied' using errcode='42501';
 end if;
 -- Lock only the caller's gate, not the gameplay room. A duplicate retry or
 -- concurrent request cannot emit another event within the cooldown.
 stamp:=clock_timestamp();
 insert into iti.reaction_gate as g(player,sent_at,request_id)
 values(u,stamp,request_id)
 on conflict(player) do update set sent_at=excluded.sent_at,request_id=excluded.request_id
 where g.sent_at<=excluded.sent_at-interval '2.5 seconds' and g.request_id<>excluded.request_id;
 if not found then return '{"ok":false}'; end if;
 -- Revalidate after waiting on the gate; never broadcast into a changed game.
 if not iti.reaction_listener(topic) then raise exception 'access denied' using errcode='42501'; end if;
 perform realtime.send(jsonb_build_object('i',request_id,'g',game_id,'u',u,'k',kind,'t',floor(extract(epoch from clock_timestamp())*1000)::bigint),'reaction',topic,true);
 return '{"ok":true}';
end $$;
revoke all on function public.iti_react(text,uuid,uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.iti_react(text,uuid,uuid,text,uuid) to authenticated;
commit;
