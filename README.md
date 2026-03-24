# Golf Charity Subscription Platform

Monorepo for a full-stack training project:
- `client`: React frontend
- `server`: Node.js + Express backend

## Day-1 Build Goal
Deliver an MVP that satisfies the PRD with incremental, traceable git commits.

## Run Locally
1. Install dependencies:
	- `npm install`
2. Configure environment files:
	- copy `client/.env.example` to `client/.env`
	- copy `server/.env.example` to `server/.env`
3. Start client and server together:
	- `npm run dev`

## Current Progress Slice
- Express API has modular routing and middleware.
- Supabase-ready auth middleware validates bearer tokens on backend.
- Frontend uses React Router with protected routes for dashboard/admin pages.
- Login/signup page is wired to Supabase auth client.
- Charity selection and contribution preference are available in subscriber dashboard.
- Public charity directory and charity profile pages are available.
- Independent donation records can be submitted and viewed by signed-in users.
- Subscription dashboard now includes status, portal handoff, and cancel/resume controls.

## Supabase Database
- SQL files are in the `supabase/sql` folder.
- Execute `schema.sql` first, then `seed.sql` from Supabase SQL Editor.
- Full notes are in `supabase/README.md`.

## Stripe Skeleton (Checkout + Webhook)
- Backend routes:
	- `POST /api/stripe/checkout-session` (auth required)
	- `POST /api/stripe/webhook` (Stripe signed events)
	- `GET /api/stripe/config`
- Required server env values:
	- `STRIPE_SECRET_KEY`
	- `STRIPE_WEBHOOK_SECRET`
	- `STRIPE_PRICE_MONTHLY`
	- `STRIPE_PRICE_YEARLY`
	- `APP_BASE_URL`
- For local webhook testing:
	- `stripe listen --forward-to localhost:4000/api/stripe/webhook`
- Full sandbox setup guide:
	- `docs/stripe-sandbox-setup.md`
