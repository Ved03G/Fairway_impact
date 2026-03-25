# Supabase Setup

## Execution Order
1. Open your Supabase project SQL Editor.
2. Run `supabase/sql/schema.sql`.
3. Run `supabase/sql/seed.sql`.
4. Run `supabase/sql/storage.sql`.

### Existing DB Hardening (Recommended)
- If your project database already has live data from earlier iterations, run:
	- `supabase/sql/score_hardening.sql`
	- `supabase/sql/prize_pool_hardening.sql`
- This script:
	- trims each user to latest 5 score rows,
	- removes invalid historical score rows,
	- enforces DB-level score constraints,
	- reinstalls latest-5 insert trigger safely,
	- enforces deterministic 40/35/remaining prize split constraints with exact pool accounting.

## What This Covers
- Auth-linked user profiles and role model (subscriber/admin)
- Stripe-ready subscription records
- Charity directory and user charity preference (minimum 10%)
- Independent donation records
- Stableford score storage with automatic latest-5 retention
- Monthly draw model (random/weighted) with simulation table
- Draw entries, winner verification, payout status
- Prize pool ledger fields for 40/35/25 tier logic and rollover tracking
- Winner proof uploads via private Supabase Storage bucket `winner-proofs` with signed URL access
- Row Level Security policies for user/admin access boundaries

## Notes
- Backend service role key bypasses RLS for server-side administrative operations.
- Assign at least one admin by promoting a profile role after user signup.
- Draw month is normalized to first day of month by constraint.
- Storage uploads are restricted so authenticated users can only write under their own folder prefix (`{auth.uid()}/...`), and proof viewing is served via short-lived signed URLs from backend.
