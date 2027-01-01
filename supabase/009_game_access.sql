begin;
-- Public Auth may accept signup requests independently of the app. Only a fresh
-- admin grant for the exact internal alias can create a row, once.
create function iti.authorize_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update iti.proofs p set created=true
 where p.alias=new.email and p.redeemed and not p.created and p.expires>now()+interval '4 minutes'
   and p.login ~ '^[a-z0-9_]{3,20}$' and new.email ~ '^p[a-f0-9]{56}@players[.]ingat[.]invalid$';
 if not found then raise exception 'registration unavailable' using errcode='42501'; end if;
 return new;
end $$;
create trigger iti_authorize_signup before insert on auth.users for each row execute function iti.authorize_signup();
revoke all on function public.iti_account_gate from public,anon,authenticated,service_role;

-- Preserve today's sessions. Refresh tokens keep the session ID. Subsequent
-- password grants need separate app approval even with a genuine Supabase JWT.
insert into iti.approved_sessions select s.id,s.user_id from auth.sessions s
 join auth.users u on u.id=s.user_id where u.raw_app_meta_data->>'iti_handle' ~ '^[a-z0-9_]{3,20}$'
 on conflict do nothing;
create function iti.require_session(cap text) returns uuid language plpgsql stable set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select from iti.guard where digest=sha256(convert_to(cap,'UTF8')))
 or not exists(select from iti.approved_sessions a where a.sid=(auth.jwt()->>'session_id')::uuid and a.player=u)
 then raise exception 'access denied' using errcode='42501'; end if;
 return u;
end $$;
create or replace function iti.seated(r uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from iti.seats s join iti.approved_sessions a on a.player=s.player
   join auth.sessions t on t.id=a.sid and t.user_id=s.player
   where s.room=r and s.player=auth.uid() and a.sid=(auth.jwt()->>'session_id')::uuid)
$$;

-- Keep the existing capability, active-session, seat, ledger, cosmetic and version
-- checks behind a private boundary. iti_table_api calls the public wrapper.
alter function public.iti_api(text,text,jsonb) set schema iti;
alter function public.iti_social(text,text,jsonb) set schema iti;
alter function public.iti_player_card(text,text,jsonb) set schema iti;
revoke all on function iti.iti_api,iti.iti_social,iti.iti_player_card from public,anon,authenticated,service_role;

create function public.iti_player_card(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap);
begin
 return iti.iti_player_card(cap,op,args);
end $$;

create function public.iti_social(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); h text:=args->>'handle'; n int;
begin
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
 return iti.iti_social(cap,op,args);
end $$;

create function iti.valid_invite(u uuid,r uuid) returns boolean language sql set search_path='' as $$
 select exists(select from iti.invites i join iti.seats s on s.player=i.sender and s.room=i.room
   join iti.friendships f on f.low=least(u,i.sender) and f.high=greatest(u,i.sender) and f.accepted
   where i.recipient=u and i.room=r and i.expires>clock_timestamp() for update of i)
$$;
create function public.iti_api(cap text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=iti.require_session(cap); res jsonb; n int; net text:=args->>'network';
 invited uuid:=(args->>'invitedRoom')::uuid;
begin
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

-- Review signals only. Large groups of friends can legitimately play many games.
create function iti.review_results() returns trigger language plpgsql set search_path='' as $$
declare winner uuid;
begin
 for winner in select player from recorded where place=1 loop
   if (select count(*) from iti.ledger where player=winner and place=1 and ended>now()-interval '10 minutes')>=8
     then perform iti.report('rapid_wins',winner); end if;
   if exists(select from iti.ledger w join iti.ledger rival on rival.game=w.game
     where w.player=winner and w.place=1 and w.ended>now()-interval '1 hour' and rival.place>1
     group by rival.player having count(*)>=12)
     then perform iti.report('repeat_pair_wins',winner); end if;
 end loop;
 return null;
end $$;
create trigger review_results after insert on iti.ledger referencing new table as recorded
 for each statement execute function iti.review_results();
revoke all on function public.iti_api,public.iti_player_card,public.iti_social from public,anon,authenticated,service_role;
grant execute on function public.iti_api,public.iti_player_card,public.iti_social to authenticated;
revoke all on all functions in schema iti from public,anon;
commit;
