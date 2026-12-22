-- Apply only to the dedicated BriefReady database.
-- No prompts, files, tokens or email addresses are stored.
create schema if not exists briefready_private;
revoke all on schema briefready_private from public, anon, authenticated;
grant usage on schema briefready_private to service_role;

create table briefready_private.usage_counters (
    scope text not null,
    bucket timestamptz not null,
    used integer not null check (used >= 0),
    primary key (scope,bucket)
);
alter table briefready_private.usage_counters enable row level security;
revoke all on briefready_private.usage_counters from public, anon, authenticated;
grant select, insert, update, delete on briefready_private.usage_counters to service_role;

-- All reservations serialize on one transaction lock; no check-then-increment race.
-- SECURITY INVOKER: caller must have service_role privileges.
create function public.reserve_briefready_ai(p_user uuid, p_day_limit integer,
    p_user_limit integer, p_minute_limit integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
    day_bucket timestamptz := date_trunc('day', now(), 'America/Los_Angeles');
    minute_bucket timestamptz := date_trunc('minute', now());
    user_scope text := 'user:' || p_user::text;
    day_count integer;
    user_count integer;
    minute_count integer;
begin
    if p_user is null or p_day_limit is null or p_user_limit is null
       or p_minute_limit is null or p_day_limit < 1 or p_user_limit < 1
       or p_minute_limit < 1 or p_user_limit > p_day_limit then
        return false;
    end if;
    perform pg_catalog.pg_advisory_xact_lock(42016391);
    delete from briefready_private.usage_counters where bucket < now() - interval '3 days';
    select used into day_count from briefready_private.usage_counters
       where scope='global:day' and bucket=day_bucket;
    select used into user_count from briefready_private.usage_counters
       where scope=user_scope and bucket=day_bucket;
    select used into minute_count from briefready_private.usage_counters
       where scope='global:minute' and bucket=minute_bucket;
    if coalesce(day_count,0)>=p_day_limit or coalesce(user_count,0)>=p_user_limit
       or coalesce(minute_count,0)>=p_minute_limit then
        return false;
    end if;
    insert into briefready_private.usage_counters(scope,bucket,used)
        values ('global:day',day_bucket,1),(user_scope,day_bucket,1),
               ('global:minute',minute_bucket,1)
    on conflict (scope,bucket) do update set used=usage_counters.used+1;
    return true;
end;
$$;
revoke all on function public.reserve_briefready_ai(uuid,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.reserve_briefready_ai(uuid,integer,integer,integer) to service_role;
