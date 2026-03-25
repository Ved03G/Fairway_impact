-- Prize Pool hardening for existing environments
-- Enforces deterministic 40/35/remaining split and exact total allocation.

begin;

-- Remove invalid historical rows that do not satisfy deterministic split.
with invalid_rows as (
  select id
  from public.prize_pools
  where tier_5_cents <> floor((subscription_pool_cents * 40)::numeric / 100)::integer
     or tier_4_cents <> floor((subscription_pool_cents * 35)::numeric / 100)::integer
     or tier_3_cents <> subscription_pool_cents - tier_5_cents - tier_4_cents
     or tier_5_cents + tier_4_cents + tier_3_cents <> subscription_pool_cents
)
delete from public.prize_pools
where id in (select id from invalid_rows);

-- Add explicit named constraints idempotently.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'prize_pools_tier_5_split_chk'
      and conrelid = 'public.prize_pools'::regclass
  ) then
    alter table public.prize_pools
      add constraint prize_pools_tier_5_split_chk
      check (tier_5_cents = floor((subscription_pool_cents * 40)::numeric / 100)::integer);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'prize_pools_tier_4_split_chk'
      and conrelid = 'public.prize_pools'::regclass
  ) then
    alter table public.prize_pools
      add constraint prize_pools_tier_4_split_chk
      check (tier_4_cents = floor((subscription_pool_cents * 35)::numeric / 100)::integer);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'prize_pools_tier_3_split_chk'
      and conrelid = 'public.prize_pools'::regclass
  ) then
    alter table public.prize_pools
      add constraint prize_pools_tier_3_split_chk
      check (tier_3_cents = subscription_pool_cents - tier_5_cents - tier_4_cents);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'prize_pools_total_exact_chk'
      and conrelid = 'public.prize_pools'::regclass
  ) then
    alter table public.prize_pools
      add constraint prize_pools_total_exact_chk
      check (tier_5_cents + tier_4_cents + tier_3_cents = subscription_pool_cents);
  end if;
end
$$;

commit;
