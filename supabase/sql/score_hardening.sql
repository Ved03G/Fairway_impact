-- Score system hardening for existing environments
-- Safe to run multiple times.

-- 1) Ensure score table exists
create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  score smallint not null,
  played_at date not null,
  created_at timestamptz not null default now()
);

-- 2) Normalize existing data before adding strict constraints
-- Keep only latest 5 rows per user (newest by played_at, then created_at)
with ranked as (
  select
    id,
    row_number() over (
      partition by user_id
      order by played_at desc, created_at desc
    ) as rn
  from public.scores
)
delete from public.scores s
using ranked r
where s.id = r.id
  and r.rn > 5;

-- Remove invalid score rows outside allowed range
-- (Safer for hardening than forcing bad historical values)
delete from public.scores
where score is null
   or score < 1
   or score > 45
   or played_at is null
   or user_id is null;

-- 3) Enforce NOT NULL at DB level
alter table public.scores
  alter column user_id set not null,
  alter column score set not null,
  alter column played_at set not null;

-- 4) Enforce score range check if missing
DO $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'scores_score_range_check'
      and conrelid = 'public.scores'::regclass
  ) then
    alter table public.scores
      add constraint scores_score_range_check check (score between 1 and 45);
  end if;
end $$;

-- 5) Keep automatic rolling latest-5 behavior on insert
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

-- 6) Helpful query index
create index if not exists idx_scores_user_id_played_at_created_at
on public.scores(user_id, played_at desc, created_at desc);
