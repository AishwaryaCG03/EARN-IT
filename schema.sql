-- Run in the Supabase SQL editor. Safe to re-run on an existing EARN IT database.
begin;
create table if not exists public.plans (
 owner uuid primary key references auth.users(id) on delete cascade,
 data jsonb not null,
 revision bigint not null default 1
);
alter table public.plans add column if not exists revision bigint not null default 1;
alter table public.plans enable row level security;
revoke all on public.plans from public, anon, authenticated;
grant select, insert on public.plans to authenticated;
grant update (data, revision) on public.plans to authenticated;
drop policy if exists own_plans on public.plans;
create policy own_plans on public.plans for all to authenticated
 using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
-- Enforce the same boundary if another permissive policy is later added.
drop policy if exists plans_owner_boundary on public.plans;
create policy plans_owner_boundary on public.plans as restrictive for all to authenticated
 using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
                    and schemaname='public' and tablename='plans') then
    alter publication supabase_realtime add table public.plans;
  end if;
end $$;
commit;
