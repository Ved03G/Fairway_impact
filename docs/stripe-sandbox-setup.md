# Stripe Sandbox Setup

Use this when your Stripe account is in test mode (sandbox).

## 1) Create products and prices in Stripe (test mode)
- Open Stripe Dashboard.
- Ensure test mode is enabled (toggle in dashboard).
- Create 2 recurring prices:
  - Monthly plan
  - Yearly plan
- Copy both price IDs (`price_...`).

## 2) Get API and webhook secrets
- API key:
  - Stripe Dashboard -> Developers -> API keys
  - Copy `Secret key` that starts with `sk_test_`
- Webhook secret for local development:
  - Install Stripe CLI and login.
  - Run:

```bash
stripe listen --forward-to localhost:4000/api/stripe/webhook
```

- Copy `whsec_...` shown by Stripe CLI.

## 3) Fill server env
In `server/.env` set:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
APP_BASE_URL=http://localhost:5173

SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_MONTHLY=price_...
STRIPE_PRICE_YEARLY=price_...

ADMIN_EMAILS=admin@example.com
```

## 4) Verify config quickly
- Start server.
- Open `GET /api/stripe/config`.
- Confirm:
  - `sandboxMode: true`
  - `missing: []`
  - `stripeReady: true`

## 5) Test checkout
- Login in app.
- Click monthly/yearly subscribe button on home page.
- You should be redirected to Stripe Checkout page.

## 6) Use Stripe test card
- Card number: `4242 4242 4242 4242`
- Any future expiry and CVC.
