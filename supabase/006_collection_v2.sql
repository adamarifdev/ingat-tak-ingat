begin;
-- Only the profile RPC can read the catalogue or claim an unlock.
create table iti.cosmetic_rules (
 kind text not null, id text not null, wins int not null, games int not null,
 primary key(kind,id)
);
insert into iti.cosmetic_rules(kind,id,wins,games) values
 ('back','classic',0,0),
 ('back','sapphire',1,0),
 ('back','midnight',3,0),
 ('back','royal',10,0),
 ('back','songket',0,15),
 ('back','kucing',20,0),
 ('back','atlas',0,50),
 ('back','dragon',35,0),
 ('back','sakura',0,100),
 ('back','malayan',50,0),
 ('back','phantom',100,0),
 ('back','eternal-cat',150,0),
 ('back','jade',0,200),
 ('back','phoenix',125,0),
 ('back','alchemist',0,250),
 ('back','arctic',175,0),
 ('back','grandmaster',250,0),
 ('back','memory',500,0),
 ('theme','emerald',0,0),
 ('theme','ocean',0,3),
 ('theme','plum',0,10),
 ('theme','noir',0,25),
 ('theme','nusantara',0,15),
 ('theme','kucing',0,40),
 ('theme','observatory',0,75),
 ('theme','palace',45,0),
 ('theme','garden',0,125),
 ('theme','istana',65,0),
 ('theme','lounge',110,0),
 ('theme','kingdom',160,0),
 ('title','rookie',0,0),
 ('title','sharp',1,0),
 ('title','master',5,0),
 ('title','legend',20,0),
 ('title','navigator',0,60),
 ('title','keeper',0,180),
 ('title','spectre',90,0),
 ('title','reborn',135,0),
 ('title','sage',0,270),
 ('title','frost',180,0),
 ('title','strategist',260,0),
 ('title','timeless',450,0);
create table iti.cosmetic_receipts (
 player uuid references iti.profiles(id) on delete cascade,
 item text not null, revealed boolean not null default false, inspected boolean not null default false,
 primary key(player,item)
);
alter table iti.cosmetic_rules enable row level security;
alter table iti.cosmetic_receipts enable row level security;
revoke all on iti.cosmetic_rules,iti.cosmetic_receipts from public,anon,authenticated;

create function iti.badges_for(v uuid, wins bigint, games bigint, longest bigint, zeros bigint)
 returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(k),'[]'::jsonb) from (values
   ('first_win',coalesce(wins,0)>=1),
   ('triple_match',exists(select 1 from iti.ledger where player=v and max_match>=3)),
   ('perfect_knock',exists(select 1 from iti.ledger where player=v and knock='safe' and score=0)),
   ('five_streak',coalesce(longest,0)>=5),
   ('ghost_hand',coalesce(zeros,0)>=1),
   ('king_chain',exists(select 1 from iti.ledger where player=v and king_chain>=3)),
   ('survivor',exists(select 1 from iti.ledger where player=v and place=1 and penalties>=6)),
   ('veteran',coalesce(games,0)>=25)) as b(k,earned) where earned;
$$;
revoke all on function iti.badges_for(uuid,bigint,bigint,bigint,bigint) from public,anon,authenticated;

-- Existing players keep all earned items without replaying old celebrations.
insert into iti.cosmetic_receipts(player,item,revealed,inspected)
 select s.id,r.kind||':'||r.id,true,true from iti.stats s join iti.cosmetic_rules r
 on r.games<=s.games and r.wins<=s.wins and r.games+r.wins>0
 union all
 select s.id,'badges:'||b,true,true from iti.stats s cross join lateral
 jsonb_array_elements_text(iti.badges_for(s.id,s.wins,s.games,s.longest,s.zeros)) b;

create or replace function public.iti_player_card(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v uuid; st record; look iti.appearance; badges jsonb; recent jsonb; g int; w int; fresh jsonb; reveals jsonb; feats jsonb;
begin
 if u is null or not exists(select 1 from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
 or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id
 where s.user_id=u and s.id=(auth.jwt()->>'session_id')::uuid and a.raw_app_meta_data->>'provider'='email' and a.raw_app_meta_data->>'iti_handle' ~ '^[a-z0-9_]{3,20}$'
 and (a.banned_until is null or a.banned_until<now()) and a.deleted_at is null)
 or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='password')
 then raise exception 'access denied' using errcode='42501'; end if;
 if not exists(select 1 from iti.profiles where id=u and handle is not null) then return '{"error":"Create your profile first."}'; end if;
 if not iti.throttle('player-card-'||u,30) then return '{"error":"Too many profile requests. Try again in a minute."}';end if;

 if op='inspect' then
   update iti.cosmetic_receipts set inspected=true, revealed=true where player=u and item=args->>'item';
   return '{}'::jsonb;
 elsif op='look' then
   select count(*),count(*) filter(where place=1) into g,w from iti.ledger where player=u;
   -- A legacy device may have a local-only loadout. Import it once, never
   -- replacing a newer choice from another device or trusting cached stats.
   if args ? 'back' and not exists(select 1 from iti.appearance where player=u)
      and (select count(*) from iti.cosmetic_rules r
           where r.id=args->>r.kind and r.games<=g and r.wins<=w)=3 then
     insert into iti.appearance(player,back,theme,title)
      values(u,args->>'back',args->>'theme',args->>'title') on conflict(player) do nothing;
   end if;
   select * into look from iti.appearance where player=u;
   return jsonb_build_object('wardrobe',jsonb_build_object('id',u,'games',g,'wins',w,'selected',
     case when look.player is not null then jsonb_build_object('back',look.back,'theme',look.theme,'title',look.title) end));
 elsif op='save' then
   select count(*),count(*) filter(where place=1) into g,w from iti.ledger where player=u;
   if (select count(*) from iti.cosmetic_rules r
       where r.id=args->>r.kind and r.games<=g and r.wins<=w) <> 3
   then return '{"error":"That appearance is locked."}';end if;
   insert into iti.appearance(player,back,theme,title) values(u,args->>'back',args->>'theme',args->>'title')
   on conflict(player) do update set back=excluded.back,theme=excluded.theme,title=excluded.title;
   return jsonb_build_object('appearance',args);
 elsif op='get' then
   select id into v from iti.profiles where handle=lower(args->>'handle');
   if v is null then return '{"error":"Player not found."}';end if;
   select * into st from iti.stats where id=v;
   select * into look from iti.appearance where player=v;

   badges:=iti.badges_for(v,st.wins,st.games,st.longest,st.zeros);
   if v=u then
     select jsonb_build_object('bestMatch',coalesce(max(max_match),0),'bestChain',coalesce(max(king_chain),0),
        'penaltyWin',coalesce(max(penalties) filter(where place=1),0)) into feats from iti.ledger where player=u;
     insert into iti.cosmetic_receipts(player,item)
       select u,r.kind||':'||r.id from iti.cosmetic_rules r
       where r.games<=st.games and r.wins<=st.wins and r.games+r.wins>0
       union all select u,'badges:'||b from jsonb_array_elements_text(badges) b
       order by 2 on conflict do nothing;
     if args->>'result' is not null and exists(select 1 from iti.ledger where player=u and game::text=args->>'result') then
       with claimed as (
         update iti.cosmetic_receipts set revealed=true where player=u and not revealed returning item
       ) select jsonb_agg(item order by item) into reveals from claimed;
     end if;
     select jsonb_agg(item) into fresh from iti.cosmetic_receipts where player=u and not inspected;
   end if;
   select coalesce(jsonb_agg(to_jsonb(h) order by h.ended desc),'[]'::jsonb) into recent from (
     select game,ended,n,score,place,total from iti.ledger where player=v order by ended desc,game desc limit 12
   ) h;
   return jsonb_build_object('playerCard',jsonb_build_object('id',v,'handle',st.handle,'name',st.name,
    'fresh',coalesce(fresh,'[]'),'reveals',coalesce(reveals,'[]'),
    'stats',coalesce(feats,'{}'::jsonb)||jsonb_build_object('games',coalesce(st.games,0),'wins',coalesce(st.wins,0),'winRate',coalesce(st."winRate",0),'longest',coalesce(st.longest,0),'hits',coalesce(st.hits,0),'zeros',coalesce(st.zeros,0)),
    'appearance',jsonb_build_object('back',coalesce(look.back,'classic'),'theme',coalesce(look.theme,'emerald'),'title',coalesce(look.title,'rookie')),
    'appearanceSaved',look.player is not null,'badges',badges,'history',recent));
 end if;
 return '{"error":"Unknown profile action."}';
end $$;
revoke all on function public.iti_player_card(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.iti_player_card(text,text,jsonb) to authenticated;
commit;
