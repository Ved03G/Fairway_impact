import { Router } from "express";
import { env } from "../config/env.js";
import { getSupabaseAdminClient } from "../config/supabase.js";
import { getStripeClient, hasStripeConfig } from "../config/stripe.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { allocateCharityContributionFromInvoice, syncSubscriptionFromStripe } from "../services/subscriptionSync.js";

const stripeRouter = Router();

function getPlanPriceId(planType) {
  if (planType === "monthly") {
    return env.stripePriceMonthly;
  }

  if (planType === "yearly") {
    return env.stripePriceYearly;
  }

  return null;
}

function getDbClient() {
  return getSupabaseAdminClient();
}

function toAmountCents(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  return Math.round(amount * 100);
}

async function resolvePlanPrice(stripe, priceId) {
  if (!stripe || !priceId) {
    return null;
  }

  try {
    const price = await stripe.prices.retrieve(priceId);
    return {
      id: price.id,
      currency: String(price.currency || "inr").toLowerCase(),
      unitAmountCents: Number(price.unit_amount || 0),
      interval: price.recurring?.interval || null,
    };
  } catch {
    return null;
  }
}

async function recordDirectDonationFromCheckoutSession(session) {
  const db = getDbClient();

  if (!db) {
    return { recorded: false, reason: "missing-admin-client" };
  }

  const sessionId = String(session?.id || "").trim();
  const userId = String(session?.metadata?.userId || session?.client_reference_id || "").trim();
  const charityId = String(session?.metadata?.charityId || "").trim();
  const amountCents = Number(session?.amount_total || 0);
  const userNote = String(session?.metadata?.note || "").trim();

  if (!sessionId || !userId || !charityId || amountCents <= 0) {
    return { recorded: false, reason: "invalid-session-metadata" };
  }

  const systemNote = `Stripe direct donation: ${sessionId}`;
  const note = userNote ? `${systemNote} | ${userNote.slice(0, 180)}` : systemNote;

  const { data: existing } = await db
    .from("independent_donations")
    .select("id")
    .eq("user_id", userId)
    .eq("note", note)
    .maybeSingle();

  if (existing?.id) {
    return { recorded: false, reason: "already-recorded", donationId: existing.id };
  }

  const { data: charity } = await db
    .from("charities")
    .select("id")
    .eq("id", charityId)
    .maybeSingle();

  if (!charity?.id) {
    return { recorded: false, reason: "charity-not-found" };
  }

  const { data, error } = await db
    .from("independent_donations")
    .insert({
      user_id: userId,
      charity_id: charityId,
      amount_cents: amountCents,
      currency: session?.currency || "inr",
      note,
      donated_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    return { recorded: false, reason: error.message };
  }

  return { recorded: true, donationId: data?.id || null };
}

stripeRouter.get("/config", async (_req, res) => {
  const missing = [];
  const stripe = getStripeClient();

  if (!env.stripeSecretKey) {
    missing.push("STRIPE_SECRET_KEY");
  }
  if (!env.stripeWebhookSecret) {
    missing.push("STRIPE_WEBHOOK_SECRET");
  }
  if (!env.stripePriceMonthly) {
    missing.push("STRIPE_PRICE_MONTHLY");
  }
  if (!env.stripePriceYearly) {
    missing.push("STRIPE_PRICE_YEARLY");
  }

  const [monthlyPlan, yearlyPlan] = await Promise.all([
    resolvePlanPrice(stripe, env.stripePriceMonthly),
    resolvePlanPrice(stripe, env.stripePriceYearly),
  ]);

  res.status(200).json({
    stripeReady: hasStripeConfig(),
    pricesReady: Boolean(env.stripePriceMonthly && env.stripePriceYearly),
    webhookReady: Boolean(env.stripeWebhookSecret),
    sandboxMode: env.stripeSecretKey.startsWith("sk_test_"),
    missing,
    plans: {
      monthly: monthlyPlan,
      yearly: yearlyPlan,
    },
  });
});

stripeRouter.post("/checkout-session", requireAuth, async (req, res, next) => {
  try {
    const stripe = getStripeClient();

    if (!stripe) {
      return res.status(500).json({ error: "Stripe is not configured" });
    }

    const { planType } = req.body || {};
    const priceId = getPlanPriceId(planType);

    if (!priceId) {
      return res.status(400).json({ error: "planType must be monthly or yearly" });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: {
        metadata: {
          userId: req.user.id,
          planType,
        },
      },
      customer_email: req.user.email,
      success_url: `${env.appBaseUrl}/dashboard?checkout=success`,
      cancel_url: `${env.appBaseUrl}/?checkout=cancel`,
      client_reference_id: req.user.id,
      metadata: {
        userId: req.user.id,
        planType,
      },
      allow_promotion_codes: true,
    });

    return res.status(200).json({
      checkoutUrl: session.url,
      sessionId: session.id,
    });
  } catch (error) {
    return next(error);
  }
});

stripeRouter.post("/donation-checkout-session", requireAuth, async (req, res, next) => {
  try {
    const stripe = getStripeClient();
    const db = getDbClient();

    if (!stripe) {
      return res.status(500).json({ error: "Stripe is not configured" });
    }

    if (!db) {
      return res.status(500).json({ error: "Supabase is not configured" });
    }

    const charityId = String(req.body?.charityId || "").trim();
    const amountCents = toAmountCents(req.body?.amount);
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 180) : "";

    if (!charityId) {
      return res.status(400).json({ error: "charityId is required" });
    }

    if (!amountCents || amountCents <= 0) {
      return res.status(400).json({ error: "amount must be a positive number" });
    }

    const { data: charity, error: charityError } = await db
      .from("charities")
      .select("id,name,is_active")
      .eq("id", charityId)
      .maybeSingle();

    if (charityError || !charity?.id || !charity?.is_active) {
      return res.status(404).json({ error: "Charity not found" });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: req.user.email,
      line_items: [
        {
          price_data: {
            currency: "inr",
            product_data: {
              name: `Direct Donation: ${charity.name}`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      client_reference_id: req.user.id,
      metadata: {
        type: "direct_donation",
        userId: req.user.id,
        charityId,
        note,
      },
      success_url: `${env.appBaseUrl}/charities/${charityId}?donation=success`,
      cancel_url: `${env.appBaseUrl}/charities/${charityId}?donation=cancel`,
    });

    return res.status(200).json({
      checkoutUrl: session.url,
      sessionId: session.id,
    });
  } catch (error) {
    return next(error);
  }
});

stripeRouter.post("/webhook", async (req, res) => {
  const stripe = getStripeClient();

  if (!stripe) {
    return res.status(500).json({ error: "Stripe is not configured" });
  }

  const signature = req.headers["stripe-signature"];

  if (!signature || !env.stripeWebhookSecret) {
    return res.status(400).json({ error: "Missing Stripe webhook signature or secret" });
  }

  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, signature, env.stripeWebhookSecret);
  } catch (error) {
    return res.status(400).json({ error: `Webhook verification failed: ${error.message}` });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;

        if (session.mode === "subscription") {
          const subscription = await stripe.subscriptions.retrieve(session.subscription);
          await syncSubscriptionFromStripe({
            userId: session.metadata?.userId || session.client_reference_id,
            stripeCustomerId: session.customer,
            stripeSubscription: subscription,
            fallbackPlanType: session.metadata?.planType,
            checkoutAmountCents: session.amount_total,
          });
        }

        if (session.mode === "payment" && session.metadata?.type === "direct_donation") {
          await recordDirectDonationFromCheckoutSession(session);
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.created": {
        const subscription = event.data.object;
        await syncSubscriptionFromStripe({
          userId: subscription.metadata?.userId,
          stripeCustomerId: subscription.customer,
          stripeSubscription: subscription,
          fallbackPlanType: subscription.metadata?.planType,
        });
        break;
      }
      case "invoice.paid":
        if (event.data.object?.subscription) {
          const subscription = await stripe.subscriptions.retrieve(event.data.object.subscription);
          await syncSubscriptionFromStripe({
            userId: event.data.object?.metadata?.userId,
            stripeCustomerId: event.data.object?.customer || subscription?.customer,
            stripeSubscription: subscription,
            fallbackPlanType: event.data.object?.metadata?.planType,
          });
        }

        await allocateCharityContributionFromInvoice({
          invoice: event.data.object,
          userId: event.data.object?.metadata?.userId,
        });
        break;
      case "invoice.payment_failed": {
        if (event.data.object?.subscription) {
          const subscription = await stripe.subscriptions.retrieve(event.data.object.subscription);
          await syncSubscriptionFromStripe({
            userId: event.data.object?.metadata?.userId,
            stripeCustomerId: event.data.object?.customer || subscription?.customer,
            stripeSubscription: subscription,
            fallbackPlanType: event.data.object?.metadata?.planType,
          });
        }
        break;
      }
      default:
        break;
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

export default stripeRouter;
