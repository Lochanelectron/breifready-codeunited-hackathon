-- Run in a NEW BriefReady project only, not an unrelated existing database.
begin;
create table public.briefs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    original_request text not null check (char_length(original_request) between 1 and 12000),
    brief text not null check (char_length(brief) <= 30000),
    review jsonb not null default '{}'::jsonb check (jsonb_typeof(review) = 'object'),
    created_at timestamptz not null default now()
);
create index briefs_user_created_idx on public.briefs(user_id, created_at desc);
alter table public.briefs enable row level security;
revoke all on public.briefs from anon, authenticated;
grant select, insert, update, delete on public.briefs to authenticated;
create policy briefs_select on public.briefs for select to authenticated
using ((select auth.uid()) = user_id and not coalesce((auth.jwt()->>'is_anonymous')::boolean, false));
create policy briefs_insert on public.briefs for insert to authenticated
with check ((select auth.uid()) = user_id and not coalesce((auth.jwt()->>'is_anonymous')::boolean, false));
create policy briefs_update on public.briefs for update to authenticated
using ((select auth.uid()) = user_id and not coalesce((auth.jwt()->>'is_anonymous')::boolean, false))
with check ((select auth.uid()) = user_id and not coalesce((auth.jwt()->>'is_anonymous')::boolean, false));
create policy briefs_delete on public.briefs for delete to authenticated
using ((select auth.uid()) = user_id and not coalesce((auth.jwt()->>'is_anonymous')::boolean, false));
commit;
