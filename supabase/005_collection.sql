begin;
create or replace function public.iti_player_card(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v uuid; st record; look iti.appearance; badges jsonb; recent jsonb; g int; w int;
begin
 if u is null or not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
 or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id
 where s.user_id=u and s.id=(auth.jwt()->>'session_id')::uuid and a.raw_app_meta_data->>'provider'='email' and a.raw_app_meta_data->>'iti_handle' ~ '^[a-z0-9_]{3,20}$'
 and (a.banned_until is null or a.banned_until<now()) and a.deleted_at is null)
 or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='password')
 then raise exception 'access denied' using errcode='42501'; end if;
 if not exists(select 1 from iti.profiles where id=u and handle is not null) then return '{"error":"Create your profile first."}'; end if;
 if not iti.throttle('player-card-'||u,30) then return '{"error":"Too many profile requests. Try again in a minute."}';end if;
 if op='save' then
   select count(*),count(*) filter(where place=1) into g,w from iti.ledger where player=u;
   if not coalesce((args->>'back'='classic' or args->>'back'='sapphire' and w>=1 or args->>'back'='midnight' and w>=3 or args->>'back'='royal' and w>=10 or args->>'back'='songket' and g>=15 or args->>'back'='kucing' and w>=20)
   and (args->>'theme'='emerald' or args->>'theme'='ocean' and g>=3 or args->>'theme'='plum' and g>=10 or args->>'theme'='noir' and g>=25 or args->>'theme'='nusantara' and g>=15 or args->>'theme'='kucing' and g>=40)
   and (args->>'title'='rookie' or args->>'title'='sharp' and w>=1 or args->>'title'='master' and w>=5 or args->>'title'='legend' and w>=20),false)
   then return '{"error":"That appearance is locked."}';end if;
   insert into iti.appearance(player,back,theme,title) values(u,args->>'back',args->>'theme',args->>'title')
   on conflict(player) do update set back=excluded.back,theme=excluded.theme,title=excluded.title;
   return jsonb_build_object('appearance',args);
 elsif op='get' then
   select id into v from iti.profiles where handle=lower(args->>'handle');
   if v is null then return '{"error":"Player not found."}';end if;
   select * into st from iti.stats where id=v;
   select * into look from iti.appearance where player=v;
   select coalesce(jsonb_agg(k),'[]'::jsonb) into badges from (values
   ('first_win',coalesce(st.wins,0)>=1),
   ('triple_match',exists(select 1 from iti.ledger where player=v and max_match>=3)),
   ('perfect_knock',exists(select 1 from iti.ledger where player=v and knock='safe' and score=0)),
   ('five_streak',coalesce(st.longest,0)>=5),
   ('ghost_hand',coalesce(st.zeros,0)>=1),
   ('king_chain',exists(select 1 from iti.ledger where player=v and king_chain>=3)),
   ('survivor',exists(select 1 from iti.ledger where player=v and place=1 and penalties>=6)),
   ('veteran',coalesce(st.games,0)>=25)) as b(k,earned) where earned;
   select coalesce(jsonb_agg(to_jsonb(h) order by h.ended desc),'[]'::jsonb) into recent from (
     select game,ended,n,score,place,total from iti.ledger where player=v order by ended desc,game desc limit 12
   ) h;
   return jsonb_build_object('playerCard',jsonb_build_object('id',v,'handle',st.handle,'name',st.name,
    'stats',jsonb_build_object('games',coalesce(st.games,0),'wins',coalesce(st.wins,0),'winRate',coalesce(st."winRate",0),'longest',coalesce(st.longest,0),'hits',coalesce(st.hits,0),'zeros',coalesce(st.zeros,0)),
    'appearance',jsonb_build_object('back',coalesce(look.back,'classic'),'theme',coalesce(look.theme,'emerald'),'title',coalesce(look.title,'rookie')),
    'appearanceSaved',look.player is not null,'badges',badges,'history',recent));
 end if;
 return '{"error":"Unknown profile action."}';
end $$;
revoke all on function public.iti_player_card(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.iti_player_card(text,text,jsonb) to authenticated;
commit;
