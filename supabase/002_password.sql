begin;
create function public.iti_account_gate(cap text,network text,login text,signup boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8'))) then
 raise exception 'denied' using errcode='42501'; end if;
 if not iti.throttle('ip-'||network,20) then return false; end if;
 if signup and not iti.throttle('new-'||network,6) then return false;end if;
 return iti.throttle('login-'||login,10);
end $$;
revoke all on function public.iti_account_gate from public,authenticated,anon;
grant execute on function public.iti_account_gate to anon,service_role;
create or replace function public.iti_api(cap text,op text,args jsonb) returns jsonb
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
 return jsonb_build_object('me',to_jsonb(p)-'google','active',(select room from iti.seats s join iti.rooms t on t.id=s.room where player=u and (t.expires is null or t.expires>now())));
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
