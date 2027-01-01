begin;
-- Extend only the snapshot returned to the game server. Never copy appearance
-- into mutable room state, and never accept a list of player IDs from a client.
create function public.iti_table_api(cap text, op text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  snapshot jsonb;
  backs jsonb;
begin
  if op not in ('read','commit') or op is null then
    raise exception 'unknown table operation';
  end if;
  -- The original function enforces the capability, session and seat checks.
  snapshot := public.iti_api(cap,op,args);
  if not (snapshot ? 'room') or snapshot#>>'{body,phase}' in ('lobby','results')
    or (op='read' and snapshot->>'room'=args->>'knownRoom'
                  and snapshot->>'version'=args->>'knownVersion') then
    return snapshot;
  end if;
  select jsonb_object_agg(s.player,a.back) into backs
    from iti.seats s join iti.appearance a on a.player=s.player
    where s.room=(snapshot->>'room')::uuid and a.back<>'classic';
  return snapshot || jsonb_build_object('backs',coalesce(backs,'{}'::jsonb));
end $$;
revoke all on function public.iti_table_api(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.iti_table_api(text,text,jsonb) to authenticated;
commit;
