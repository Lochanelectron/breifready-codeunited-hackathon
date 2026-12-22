-- Additive migration: old RPC remains available during rollout.
-- Reuse existing account-day counts and private counters. No global caps.
create or replace function public.reserve_briefready_ai_v2(
  p_scope text, p_daily_limit integer, p_minute_limit integer
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  t timestamptz;
  day_bucket timestamptz;
  daily_used integer;
  recent_used bigint;
  rolling_scope text;
begin
  if p_scope is null or p_scope !~ '^(user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|guest:[0-9a-f]{64})$'
    or p_daily_limit is null or p_minute_limit is null
    or p_daily_limit < 1 or p_minute_limit < 1 then
    return 'invalid';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_scope,42016391));
  t := pg_catalog.clock_timestamp();
  day_bucket := pg_catalog.date_trunc('day',t,'America/Los_Angeles');
  rolling_scope := 'rolling:' || p_scope;
  select used into daily_used from briefready_private.usage_counters
    where scope=p_scope and bucket=day_bucket;
  if coalesce(daily_used,0)>=p_daily_limit then return 'daily'; end if;
  select coalesce(sum(used),0) into recent_used from briefready_private.usage_counters
    where scope=rolling_scope and bucket>t-interval '60 seconds';
  if recent_used>=p_minute_limit then return 'minute'; end if;
  insert into briefready_private.usage_counters(scope,bucket,used)
    values (p_scope,day_bucket,1),(rolling_scope,t,1)
  on conflict(scope,bucket) do update set used=usage_counters.used+1;
  -- Opportunistic bounded cleanup; skip rows locked by other requests.
  delete from briefready_private.usage_counters c
    using (select scope,bucket from briefready_private.usage_counters
           where bucket<t-interval '3 days'
           limit 100 for update skip locked) old
    where c.scope=old.scope and c.bucket=old.bucket;
  return 'ok';
end;
$$;
revoke all on function public.reserve_briefready_ai_v2(text,integer,integer) from public, anon, authenticated;
grant execute on function public.reserve_briefready_ai_v2(text,integer,integer) to service_role;
