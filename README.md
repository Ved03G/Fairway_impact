# Fairway Impact

Fairway Impact is a full-stack charity subscription platform where users can subscribe, support causes, and participate in transparent monthly draw operations.

This repository is a JavaScript monorepo with:
- `client`: React + Vite frontend
- `server`: Node.js + Express API

## Tech Stack

- Frontend: React, Vite, React Router
- Backend: Express
- Auth + Data: Supabase
- Payments: Stripe Checkout + Webhooks
- Deployment: Vercel (frontend) + Render (backend)

## Project Structure

```text
.
|-- client/               # React app
|-- server/               # Express API
|-- supabase/sql/         # Schema, seed, storage scripts
|-- docs/                 # Setup docs (including Stripe sandbox)
|-- scripts/              # Utility scripts
|-- package.json          # Workspace scripts
```

## Prerequisites

- Node.js 20+
- npm 10+
- Supabase project (URL + keys)
- Stripe test account (API key, webhook secret, price IDs)

## Quick Start (Local)

1. Install dependencies at the repository root:

```bash
npm install
```

2. Create environment files:

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
```

3. Fill in environment variables in both files.

4. Start frontend + backend together:

```bash
npm run dev
```

Default local URLs:
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`

## Environment Variables

### Frontend (`client/.env`)

- `VITE_API_BASE_URL` (example: `http://localhost:4000`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### Backend (`server/.env`)

- `PORT` (default: `4000`)
- `CLIENT_ORIGIN` (supports comma-separated origins)
- `APP_BASE_URL` (frontend URL used by Stripe redirects)
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_MONTHLY`
- `STRIPE_PRICE_YEARLY`
- `PRIZE_POOL_PERCENT`
- `ADMIN_EMAILS`

Use the example files:
- `client/.env.example`
- `server/.env.example`

## Available Scripts

From repository root:

- `npm run dev`: run frontend and backend in parallel
- `npm run dev:client`: run only frontend
- `npm run dev:server`: run only backend
- `npm run install:all`: install workspace dependencies

From workspace packages:

- `npm run build -w client`: production frontend build
- `npm run start -w server`: start backend in production mode

## Supabase Setup

SQL scripts are in `supabase/sql`.

Run in this order (Supabase SQL Editor):
1. `schema.sql`
2. `seed.sql`
3. `storage.sql`

See `supabase/README.md` for full setup notes.

## Stripe Setup

Key API routes:
- `GET /api/stripe/config`
- `POST /api/stripe/checkout-session`
- `POST /api/stripe/webhook`

Local webhook forwarding:

```bash
stripe listen --forward-to localhost:4000/api/stripe/webhook
```

Detailed guide: `docs/stripe-sandbox-setup.md`

## Draw Validation Script

Run:

```bash
node scripts/validate_draw_month.mjs
```

It simulates and publishes draw cycles, then validates draw-related records.

## Deployment

### Frontend (Vercel)

- Root directory: `client`
- Build command: `npm run build`
- Output directory: `dist`
- Required env vars:
  - `VITE_API_BASE_URL`
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

### Backend (Render)

- Root directory: `server`
- Build command: `npm ci`
- Start command: `npm start`
- Required env vars:
  - `CLIENT_ORIGIN`
  - `APP_BASE_URL`
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `STRIPE_SECRET_KEY`
  - `STRIPE_WEBHOOK_SECRET`
  - `STRIPE_PRICE_MONTHLY`
  - `STRIPE_PRICE_YEARLY`
  - `PRIZE_POOL_PERCENT`
  - `ADMIN_EMAILS`

## Notes

- The API base URL and CORS origin handling are normalized to reduce trailing slash and multi-origin deployment issues.
- Stripe success/cancel URLs are derived from `APP_BASE_URL`.
- Winner proof storage is configured for signed/private access.
