create table public.plans (
 owner uuid primary key references auth.users(id) on delete cascade,
 data jsonb not null,
 revision bigint not null default 1
);
alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
grant select,insert,update on public.plans to authenticated;
create policy own_plans on public.plans for all to authenticated
 using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
