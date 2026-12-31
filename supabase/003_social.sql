begin;
create table iti.friendships (
 low uuid not null references iti.profiles(id) on delete cascade,
 high uuid not null references iti.profiles(id) on delete cascade,
 sender uuid not null references iti.profiles(id) on delete cascade,
 accepted boolean not null default false,
 created timestamptz not null default now(),
 primary key(low,high), check(low<high), check(sender=low or sender=high)
);
create index friendship_high on iti.friendships(high);
create table iti.social_seen(player uuid primary key references iti.profiles(id) on delete cascade, seen timestamptz not null);
create table iti.invites (
 recipient uuid not null references iti.profiles(id) on delete cascade,
 sender uuid not null references iti.profiles(id) on delete cascade,
 room uuid not null references iti.rooms(id) on delete cascade,
 expires timestamptz not null,
 primary key(recipient,room), check(recipient<>sender)
);
alter table iti.friendships enable row level security;
alter table iti.social_seen enable row level security;
alter table iti.invites enable row level security;
revoke all on iti.friendships,iti.social_seen,iti.invites from public,anon,authenticated;
create function public.iti_social(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v uuid; r iti.rooms; rel iti.friendships; friends jsonb; invites jsonb;
begin
 if u is null or not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
 or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id
 where s.user_id=u and s.id=(auth.jwt()->>'session_id')::uuid and a.raw_app_meta_data->>'provider'='email' and a.raw_app_meta_data->>'iti_handle' ~ '^[a-z0-9_]{3,20}$'
 and (a.banned_until is null or a.banned_until<now()) and a.deleted_at is null)
 or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='password')
 then raise exception 'access denied' using errcode='42501'; end if;
 if not exists(select 1 from iti.profiles where id=u and handle is not null) then return '{"error":"Create your profile first."}'; end if;
 if not iti.throttle('social-'||u,35) then return '{"error":"Too many friend actions. Try again in a minute."}'; end if;
 insert into iti.social_seen as p values(u,now()) on conflict(player) do update set seen=excluded.seen where p.seen<now()-interval '30 seconds';
 if op in ('request','accept','remove','invite') then
   select id into v from iti.profiles where handle=lower(trim(args->>'handle')) and id<>u;
   if v is null then return '{"error":"Player not found."}'; end if;
   select * into rel from iti.friendships where low=least(u,v) and high=greatest(u,v);
   if op='request' then
     if rel.low is null then
       if (select count(*) from iti.friendships where low=u or high=u)>=100 or (select count(*) from iti.friendships where low=v or high=v)>=100 then return '{"error":"Friend list is full."}'; end if;
       insert into iti.friendships(low,high,sender) values(least(u,v),greatest(u,v),u) on conflict do nothing;
     end if;
   elsif op='accept' then
     if rel.low is null or rel.sender=u then return '{"error":"No incoming request."}';end if;
     update iti.friendships set accepted=true where low=least(u,v) and high=greatest(u,v) and sender=v;
   elsif op='remove' then
     delete from iti.friendships where low=least(u,v) and high=greatest(u,v);
     delete from iti.invites where (recipient=u and sender=v) or (recipient=v and sender=u);
   elsif op='invite' then
     if rel.accepted is distinct from true then return '{"error":"Add this player as a friend first."}'; end if;
     select t.* into r from iti.rooms t join iti.seats s on s.room=t.id where s.player=u and t.body->>'phase'='lobby' and t.expires>now();
     if r.id is null then return '{"error":"Create or join a lobby first."}';end if;
     if exists(select 1 from iti.seats s join iti.rooms t on s.room=t.id where s.player=v and (t.expires is null or t.expires>now())) then return '{"error":"This friend is already in a party."}';end if;
     insert into iti.invites(recipient,sender,room,expires) values(v,u,r.id,now()+interval '15 minutes')
       on conflict(recipient,room) do update set sender=excluded.sender,expires=excluded.expires;
   end if;
 elsif op='dismiss' then
   delete from iti.invites where recipient=u and room=(args->>'room')::uuid;
 elsif op<>'list' then return '{"error":"Unknown friend action."}';
 end if;
 select coalesce(jsonb_agg(t order by t->>'name'),'[]'::jsonb) into friends from (
  select jsonb_build_object('id',p.id,'handle',p.handle,'name',p.name,
   'status',case when f.accepted then 'friend' when f.sender=u then 'sent' else 'incoming' end,
   'activity',case when not f.accepted then 'unknown'
    when exists(select 1 from iti.seats s join iti.rooms r2 on r2.id=s.room where s.player=p.id and s.seen>now()-interval '30 seconds' and (r2.expires is null or r2.expires>now())) then 'in party'
    when exists(select 1 from iti.social_seen ss where ss.player=p.id and ss.seen>now()-interval '2 minutes') then 'recently active'
    else 'away' end) t
  from iti.friendships f join iti.profiles p on p.id=case when f.low=u then f.high else f.low end
  where f.low=u or f.high=u
 ) q;
 select coalesce(jsonb_agg(t),'[]'::jsonb) into invites from (
  select jsonb_build_object('room',i.room,'code',r3.code,'name',p.name,'handle',p.handle) t
  from iti.invites i join iti.rooms r3 on r3.id=i.room join iti.profiles p on p.id=i.sender
  join iti.friendships f on f.low=least(i.sender,u) and f.high=greatest(i.sender,u) and f.accepted
  join iti.seats s on s.player=i.sender and s.room=i.room
  where i.recipient=u and i.expires>now() and r3.expires>now() and r3.body->>'phase'='lobby'
  and not exists(select 1 from iti.seats where player=u and room=i.room)
  order by i.expires desc limit 30
 ) q;
 return jsonb_build_object('friends',friends,'invites',invites);
end $$;
revoke all on function public.iti_social(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.iti_social(text,text,jsonb) to authenticated;
commit;
