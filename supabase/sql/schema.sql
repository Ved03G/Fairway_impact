-- Golf Charity Subscription Platform
-- Supabase schema for core PRD modules

create extension if not exists pgcrypto;

-- Generic updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Validate draw numbers (exactly 5 unique values, each in Stableford range)
create or replace function public.valid_draw_numbers(numbers smallint[])
returns boolean
language sql
immutable
as $$
  select
    numbers is not null
    and cardinality(numbers) = 5
    and (
      select count(distinct n) from unnest(numbers) as n
    ) = 5
    and (
      select bool_and(n between 1 and 45) from unnest(numbers) as n
    );
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'subscriber' check (role in ('subscriber', 'admin')),
  full_name text,
  avatar_url text,
  country_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Admin helper for RLS policies
create or replace function public.is_admin(check_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = check_user_id
      and p.role = 'admin'
  );
$$;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null default 'stripe' check (source in ('stripe', 'seed')),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan_type text not null check (plan_type in ('monthly', 'yearly')),
  status text not null default 'inactive' check (
    status in ('active', 'inactive', 'canceled', 'past_due', 'trialing', 'incomplete', 'lapsed')
  ),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'usd',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.charities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  image_url text,
  website_url text,
  location text,
  upcoming_events jsonb not null default '[]'::jsonb,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_charity_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  charity_id uuid not null references public.charities(id),
  contribution_percent numeric(5,2) not null default 10.00 check (
    contribution_percent >= 10.00 and contribution_percent <= 100.00
  ),
  pending_contribution_percent numeric(5,2) check (
    pending_contribution_percent is null
    or (pending_contribution_percent >= 10.00 and pending_contribution_percent <= 100.00)
  ),
  updated_at timestamptz not null default now()
);

create table if not exists public.independent_donations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  charity_id uuid not null references public.charities(id),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'usd',
  note text,
  donated_at timestamptz not null default now()
);

create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  score smallint not null check (score between 1 and 45),
  played_at date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.draws (
  id uuid primary key default gen_random_uuid(),
  draw_month date not null unique,
  draw_mode text not null check (draw_mode in ('random', 'weighted')),
  status text not null default 'draft' check (status in ('draft', 'simulated', 'published')),
  drawn_numbers smallint[] check (public.valid_draw_numbers(drawn_numbers)),
  simulated_at timestamptz,
  published_at timestamptz,
  jackpot_rollover_cents integer not null default 0 check (jackpot_rollover_cents >= 0),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (draw_month = date_trunc('month', draw_month)::date)
);

create table if not exists public.draw_simulations (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws(id) on delete cascade,
  generated_numbers smallint[] not null check (public.valid_draw_numbers(generated_numbers)),
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.draw_entries (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  player_numbers smallint[] not null check (public.valid_draw_numbers(player_numbers)),
  matched_count smallint not null default 0 check (matched_count between 0 and 5),
  eligible boolean not null default true,
  created_at timestamptz not null default now(),
  unique (draw_id, user_id)
);

create table if not exists public.prize_pools (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null unique references public.draws(id) on delete cascade,
  active_subscriber_count integer not null check (active_subscriber_count >= 0),
  subscription_pool_cents integer not null check (subscription_pool_cents >= 0),
  rollover_in_cents integer not null default 0 check (rollover_in_cents >= 0),
  tier_5_cents integer not null check (tier_5_cents >= 0),
  tier_4_cents integer not null check (tier_4_cents >= 0),
  tier_3_cents integer not null check (tier_3_cents >= 0),
  rollover_out_cents integer not null default 0 check (rollover_out_cents >= 0),
  created_at timestamptz not null default now(),
  check (tier_5_cents = floor((subscription_pool_cents * 40)::numeric / 100)::integer),
  check (tier_4_cents = floor((subscription_pool_cents * 35)::numeric / 100)::integer),
  check (tier_3_cents = subscription_pool_cents - tier_5_cents - tier_4_cents),
  check (tier_5_cents + tier_4_cents + tier_3_cents = subscription_pool_cents)
);

create table if not exists public.winners (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_tier smallint not null check (match_tier in (3, 4, 5)),
  prize_cents integer not null check (prize_cents >= 0),
  payout_status text not null default 'pending' check (payout_status in ('pending', 'paid')),
  proof_url text,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_user_id on public.subscriptions(user_id);
create index if not exists idx_scores_user_id_played_at on public.scores(user_id, played_at desc);
create index if not exists idx_draw_entries_draw_id on public.draw_entries(draw_id);
create index if not exists idx_winners_draw_id on public.winners(draw_id);
create index if not exists idx_winners_user_id on public.winners(user_id);

create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create trigger set_subscriptions_updated_at
before update on public.subscriptions
for each row
execute function public.set_updated_at();

create trigger set_charities_updated_at
before update on public.charities
for each row
execute function public.set_updated_at();

create trigger set_draws_updated_at
before update on public.draws
for each row
execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_auth_user();

create or replace function public.enforce_latest_five_scores()
returns trigger
language plpgsql
as $$
begin
  delete from public.scores s
  where s.id in (
    select id
    from public.scores
    where user_id = new.user_id
    order by played_at asc, created_at asc
    offset 5
  );

  return new;
end;
$$;

drop trigger if exists keep_latest_five_scores on public.scores;
create trigger keep_latest_five_scores
after insert on public.scores
for each row
execute function public.enforce_latest_five_scores();

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.charities enable row level security;
alter table public.user_charity_preferences enable row level security;
alter table public.independent_donations enable row level security;
alter table public.scores enable row level security;
alter table public.draws enable row level security;
alter table public.draw_simulations enable row level security;
alter table public.draw_entries enable row level security;
alter table public.prize_pools enable row level security;
alter table public.winners enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
drop policy if exists "subscriptions_select_own_or_admin" on public.subscriptions;
drop policy if exists "subscriptions_insert_admin" on public.subscriptions;
drop policy if exists "subscriptions_update_admin" on public.subscriptions;
drop policy if exists "charities_public_read_active" on public.charities;
drop policy if exists "charities_admin_write" on public.charities;
drop policy if exists "charity_pref_select_own_or_admin" on public.user_charity_preferences;
drop policy if exists "charity_pref_insert_own_or_admin" on public.user_charity_preferences;
drop policy if exists "charity_pref_update_own_or_admin" on public.user_charity_preferences;
drop policy if exists "donations_select_own_or_admin" on public.independent_donations;
drop policy if exists "donations_insert_authenticated" on public.independent_donations;
drop policy if exists "scores_select_own_or_admin" on public.scores;
drop policy if exists "scores_insert_own" on public.scores;
drop policy if exists "scores_update_admin" on public.scores;
drop policy if exists "scores_delete_admin" on public.scores;
drop policy if exists "draws_select_published_or_admin" on public.draws;
drop policy if exists "draws_admin_write" on public.draws;
drop policy if exists "draw_simulations_admin_only" on public.draw_simulations;
drop policy if exists "draw_entries_select_own_or_admin" on public.draw_entries;
drop policy if exists "draw_entries_admin_write" on public.draw_entries;
drop policy if exists "prize_pools_select_admin" on public.prize_pools;
drop policy if exists "prize_pools_admin_write" on public.prize_pools;
drop policy if exists "winners_select_own_or_admin" on public.winners;
drop policy if exists "winners_admin_write" on public.winners;

create policy "profiles_select_own_or_admin"
on public.profiles
for select
using (auth.uid() = id or public.is_admin(auth.uid()));

create policy "profiles_update_own_or_admin"
on public.profiles
for update
using (auth.uid() = id or public.is_admin(auth.uid()))
with check (auth.uid() = id or public.is_admin(auth.uid()));

create policy "subscriptions_select_own_or_admin"
on public.subscriptions
for select
using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "subscriptions_insert_admin"
on public.subscriptions
for insert
with check (public.is_admin(auth.uid()));

create policy "subscriptions_update_admin"
on public.subscriptions
for update
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "charities_public_read_active"
on public.charities
for select
using (is_active = true or public.is_admin(auth.uid()));

create policy "charities_admin_write"
on public.charities
for all
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "charity_pref_select_own_or_admin"
on public.user_charity_preferences
for select
using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "charity_pref_insert_own_or_admin"
on public.user_charity_preferences
for insert
with check (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "charity_pref_update_own_or_admin"
on public.user_charity_preferences
for update
using (auth.uid() = user_id or public.is_admin(auth.uid()))
with check (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "donations_select_own_or_admin"
on public.independent_donations
for select
using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "donations_insert_authenticated"
on public.independent_donations
for insert
with check (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "scores_select_own_or_admin"
on public.scores
for select
using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "scores_insert_own"
on public.scores
for insert
with check (auth.uid() = user_id);

create policy "scores_update_admin"
on public.scores
for update
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "scores_delete_admin"
on public.scores
for delete
using (public.is_admin(auth.uid()));

create policy "draws_select_published_or_admin"
on public.draws
for select
using (status = 'published' or public.is_admin(auth.uid()));

create policy "draws_admin_write"
on public.draws
for all
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "draw_simulations_admin_only"
on public.draw_simulations
for all
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "draw_entries_select_own_or_admin"
on public.draw_entries
for select
using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "draw_entries_admin_write"
on public.draw_entries
for all
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "prize_pools_select_admin"
on public.prize_pools
for select
using (public.is_admin(auth.uid()));

create policy "prize_pools_admin_write"
on public.prize_pools
for all
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

create policy "winners_select_own_or_admin"
on public.winners
for select
using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "winners_admin_write"
on public.winners
for all
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));
