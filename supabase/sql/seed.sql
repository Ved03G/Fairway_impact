-- Seed data for Golf Charity Subscription Platform
-- Run after schema.sql

insert into public.charities (
  name,
  slug,
  description,
  image_url,
  website_url,
  location,
  upcoming_events,
  is_featured,
  is_active
)
values
(
  'First Tee Future Fund',
  'first-tee-future-fund',
  'Supports junior players from underserved communities with training, equipment, and mentorship.',
  'https://images.unsplash.com/photo-1592919505780-303950717480',
  'https://example.org/first-tee-future-fund',
  'Manchester, UK',
  '[{"title":"Spring Charity Golf Day","date":"2026-05-10"}]'::jsonb,
  true,
  true
),
(
  'Greens for Good Health',
  'greens-for-good-health',
  'Funds mobile health screenings and chronic care support programs in local communities.',
  'https://images.unsplash.com/photo-1584515933487-779824d29309',
  'https://example.org/greens-for-good-health',
  'Leeds, UK',
  '[{"title":"Wellness Open Fundraiser","date":"2026-06-21"}]'::jsonb,
  false,
  true
),
(
  'Waterways Restoration Trust',
  'waterways-restoration-trust',
  'Restores wetlands and river ecosystems using volunteer-led conservation projects.',
  'https://images.unsplash.com/photo-1527489377706-5bf97e608852',
  'https://example.org/waterways-restoration-trust',
  'Bristol, UK',
  '[{"title":"Riverbank Cleanup Classic","date":"2026-07-03"}]'::jsonb,
  false,
  true
),
(
  'Hope Caddie Foundation',
  'hope-caddie-foundation',
  'Provides scholarships and emergency grants for golf support workers and families.',
  'https://images.unsplash.com/photo-1521412644187-c49fa049e84d',
  'https://example.org/hope-caddie-foundation',
  'London, UK',
  '[{"title":"Evening Gala and Pro-Am","date":"2026-08-14"}]'::jsonb,
  false,
  true
),
(
  'Drive to Learn Initiative',
  'drive-to-learn-initiative',
  'Builds after-school STEM programs tied to sports analytics and youth leadership.',
  'https://images.unsplash.com/photo-1509062522246-3755977927d7',
  'https://example.org/drive-to-learn-initiative',
  'Birmingham, UK',
  '[{"title":"Junior STEM Scramble","date":"2026-09-18"}]'::jsonb,
  false,
  true
)
on conflict (slug) do update
set
  name = excluded.name,
  description = excluded.description,
  image_url = excluded.image_url,
  website_url = excluded.website_url,
  location = excluded.location,
  upcoming_events = excluded.upcoming_events,
  is_featured = excluded.is_featured,
  is_active = excluded.is_active,
  updated_at = now();

-- Create one draft draw for the current month to bootstrap admin flow
insert into public.draws (
  draw_month,
  draw_mode,
  status,
  drawn_numbers,
  jackpot_rollover_cents
)
values (
  date_trunc('month', now())::date,
  'random',
  'draft',
  array[7, 12, 19, 28, 41]::smallint[],
  0
)
on conflict (draw_month) do update
set
  draw_mode = excluded.draw_mode,
  status = excluded.status,
  drawn_numbers = excluded.drawn_numbers,
  updated_at = now();

-- Optional helper example to promote an existing auth user as admin (edit email first)
-- update public.profiles
-- set role = 'admin', updated_at = now()
-- where id in (
--   select id from auth.users where email = 'your-admin-email@example.com'
-- );
