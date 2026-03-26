-- Patch existing databases for dual subscription source handling.
-- Run this once on environments created before source column existed.

alter table public.subscriptions
add column if not exists source text;

update public.subscriptions
set source = case
  when stripe_subscription_id is not null or stripe_customer_id is not null then 'stripe'
  else 'seed'
end
where source is null;

alter table public.subscriptions
alter column source set default 'stripe';

alter table public.subscriptions
alter column source set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'subscriptions_source_check'
  ) then
    alter table public.subscriptions
    add constraint subscriptions_source_check
    check (source in ('stripe', 'seed'));
  end if;
end $$;
