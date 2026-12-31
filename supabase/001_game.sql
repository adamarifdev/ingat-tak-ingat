begin;
create schema iti;
revoke all on schema iti from public, anon, authenticated;
create table iti.guard (digest bytea primary key);
create table iti.profiles (
 id uuid primary key references auth.users(id), name text not null default '', handle text unique,
 avatar text not null default '', google text not null default ''
);
create table iti.rooms (
 id uuid primary key default gen_random_uuid(), code text unique check(code ~ '^[0-9]{4}$'),
 version int not null default 1, body jsonb not null, expires timestamptz
);
create table iti.seats (
 player uuid primary key references iti.profiles, room uuid not null references iti.rooms on delete cascade,
 seen timestamptz not null default now()
);
create index seats_room on iti.seats(room);
create table iti.limits (key text primary key, started timestamptz not null, attempts int not null);
create table iti.ledger (
 game uuid, player uuid references iti.profiles, series uuid not null, n int not null,
 ended timestamptz not null default now(), last_game boolean not null,
 score int not null, place int not null, total int not null, set_place int not null,
 zero boolean not null, knock text, hits int not null, misses int not null,
 punished boolean not null, dare text not null, primary key(game,player), unique(series,n,player)
);
create index ledger_player on iti.ledger(player,ended desc);
alter table iti.rooms enable row level security;
alter table iti.profiles enable row level security;
alter table iti.guard enable row level security;
alter table iti.limits enable row level security;
alter table iti.seats enable row level security;
alter table iti.ledger enable row level security;
create table public.iti_changes(room uuid primary key, version int not null);
alter table public.iti_changes enable row level security;
revoke all on public.iti_changes from public, anon, authenticated;
grant select on public.iti_changes to authenticated;
create function iti.seated(r uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from iti.seats where room=r and player=(select auth.uid()))
$$;
revoke all on function iti.seated from public, anon;
grant execute on function iti.seated to authenticated;
create policy mine on public.iti_changes for select to authenticated using (iti.seated(room));
alter publication supabase_realtime add table public.iti_changes;

create view iti.stats with (security_invoker=true) as
with runs as (
 select *,count(*) filter(where place>1) over(partition by player order by ended,game) as grp
 from iti.ledger
), streaks as (
 select player,grp,count(*) filter(where place=1) as streak from runs group by player,grp
), sums as (
 select player,count(*) games,count(*) filter(where place=1) wins,
 count(*) filter(where last_game) sets,count(*) filter(where last_game and set_place=1) as "setWins",
 round(avg(score),2) average,min(score) lowest,
 count(*) filter(where knock='safe') as safe,count(*) filter(where knock='failed') as failed,
 sum(hits) hits,sum(misses) misses,count(*) filter(where zero) as zeros,
 count(*) filter(where punished) punishments from iti.ledger group by player
)
select p.id,p.handle,p.name,p.avatar,s.games,s.wins,s.sets,s."setWins",s.average,s.lowest,s.safe,s.failed,s.hits,s.misses,s.zeros,s.punishments,
 round(100.0*s.wins/nullif(s.games,0),1) as "winRate",
 round(100.0*s."setWins"/nullif(s.sets,0),1) as "setRate",
 round(100.0*s.safe/nullif(s.safe+s.failed,0),1) as "knockRate",
 round(100.0*s.hits/nullif(s.hits+s.misses,0),1) as "matchRate",
 (select max(streak) from streaks where player=p.id) as longest,
 (select streak from streaks where player=p.id order by grp desc limit 1) as current
from iti.profiles p left join sums s on p.id=s.player where p.handle is not null;

create function iti.throttle(k text,lim int) returns boolean language plpgsql set search_path='' as $$
declare n int;
begin
 insert into iti.limits as l values(k,now(),1) on conflict(key) do update
 set started=case when l.started<now()-interval '1 minute' then now() else l.started end,
 attempts=case when l.started<now()-interval '1 minute' then 1 else l.attempts+1 end
 returning attempts into n;
 return n<=lim;
end $$;

create function public.iti_api(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); p iti.profiles; r iti.rooms; b jsonb; m jsonb; live jsonb; pic text;
begin
 if u is null or not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
 or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id
 where s.user_id=u and s.id=(auth.jwt()->>'session_id')::uuid and a.raw_app_meta_data->>'provider'='google'
 and (a.banned_until is null or a.banned_until<now()) and a.deleted_at is null)
 or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='oauth')
 then raise exception 'access denied' using errcode='42501';end if;
 if not iti.throttle('api-'||u,180) then return '{"error":"Too many actions. Wait one minute."}'; end if;
 if op='home' then
 select i.identity_data->>'avatar_url' into pic from auth.identities i where i.user_id=u and i.provider='google' limit 1;
 if pic is null or pic !~ '^https://[a-z0-9-]+[.]googleusercontent[.]com/' then pic:='';end if;
 insert into iti.profiles(id,avatar,google) values(u,pic,pic) on conflict(id) do nothing;
 end if;
 select * into p from iti.profiles where id=u;
 if op='profile' then
 if args->>'handle' !~ '^[a-z0-9_]{3,20}$' or length(trim(args->>'name')) not between 1 and 30
 then return '{"error":"Choose a valid username and display name."}';end if;
 update iti.profiles set name=trim(args->>'name'),handle=args->>'handle',
 avatar=case when args->>'avatar'='google' then google else '' end where id=u returning * into p;
 end if;
 if op='home' or op='profile' then
 return jsonb_build_object('me',to_jsonb(p),'active',(select room from iti.seats s join iti.rooms t on t.id=s.room where player=u and (t.expires is null or t.expires>now())));
 end if;
 if p.handle is null then return '{"error":"Choose your username first."}';end if;
 if op='stats' then return jsonb_build_object('stats',(select jsonb_agg(st) from iti.stats st));end if;
 if op='history' then return jsonb_build_object('history',coalesce((select jsonb_agg(t) from
 (select * from iti.ledger where player=u order by ended desc limit 50 offset greatest(0,(args->>'offset')::int)) t),'[]'));end if;
 if op in ('create','join') then
 if not iti.throttle('party-'||u,8) or not iti.throttle('network-'||(args->>'network'),40)
 then return '{"error":"Too many attempts. Try again in a minute."}';end if;
 delete from iti.rooms where expires<=now();
 if exists(select from iti.seats where player=u) then return '{"error":"You are already in a party."}';end if;
 end if;
 if op='create' then
 insert into iti.rooms(code,body,expires) values(args->>'code',args->'body',now()+interval '24 hours') returning * into r;
 insert into iti.seats(player,room) values(u,r.id);
 insert into public.iti_changes values(r.id,1);
 elsif op='join' then
 select * into r from iti.rooms where code=args->>'code' and body->>'phase'='lobby';
 if r.id is null then return '{"error":"Party unavailable."}';end if;
 elsif op='read' then
 update iti.seats set seen=now() where player=u and seen<now()-interval '8 seconds';
 select t.* into r from iti.rooms t join iti.seats s on s.room=t.id where s.player=u and (t.expires is null or t.expires>now());
 elsif op='commit' then
 select * into r from iti.rooms where id=(args->>'room')::uuid and (expires is null or expires>now()) for update;
 if r.version is distinct from (args->>'version')::int or r.id is null then return '{"retry":true}';end if;
 if not exists(select from iti.seats where room=r.id and player=u) and
 not (args->>'action'='join' and r.body->>'phase'='lobby' and r.code=args->>'code') then raise exception 'not seated';end if;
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
revoke all on function public.iti_api from public,anon,authenticated;
grant execute on function public.iti_api to authenticated;
commit;
