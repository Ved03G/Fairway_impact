import { Router } from "express";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { getStripeClient } from "../config/stripe.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { evaluateSubscriptionAccess, syncLapsedStatusIfNeeded } from "../services/subscriptionAccess.js";
import { syncSubscriptionFromStripe } from "../services/subscriptionSync.js";

const subscriptionsRouter = Router();

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

async function getUserSubscription(db, userId) {
  const { data, error } = await db
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

function normalizeSource(subscription) {
  const raw = String(subscription?.source || "").toLowerCase();

  if (raw === "seed" || raw === "stripe") {
    return raw;
  }

  if (subscription?.stripe_subscription_id || subscription?.stripe_customer_id) {
    return "stripe";
  }

  return "seed";
}

subscriptionsRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const db = getDbClient();

    if (!db) {
      return res.status(500).json({ error: "Supabase is not configured" });
    }

    const subscription = await getUserSubscription(db, req.user.id);
    const access = evaluateSubscriptionAccess(subscription);
    await syncLapsedStatusIfNeeded(db, subscription, access);

    if (!subscription) {
      return res.status(200).json({ subscription: null });
    }

    return res.status(200).json({
      subscription: {
        ...subscription,
        raw_status: subscription.status,
        status: access.effectiveStatus,
      },
      access,
    });
  } catch (error) {
    return next(error);
  }
});

subscriptionsRouter.post("/portal-session", requireAuth, async (req, res, next) => {
  try {
    const db = getDbClient();
    const stripe = getStripeClient();

    if (!db || !stripe) {
      return res.status(500).json({ error: "Subscription services are not configured" });
    }

    const subscription = await getUserSubscription(db, req.user.id);

    if (!subscription) {
      return res.status(404).json({ error: "No subscription found for current user" });
    }

    const source = normalizeSource(subscription);

    if (source !== "stripe") {
      return res.status(400).json({ error: "Demo subscriptions do not have Stripe billing management" });
    }

    if (!subscription?.stripe_customer_id) {
      return res.status(404).json({ error: "No Stripe customer found for current user" });
    }

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id,
      return_url: `${process.env.APP_BASE_URL || "http://localhost:5173"}/dashboard`,
    });

    return res.status(200).json({ url: portalSession.url });
  } catch (error) {
    return next(error);
  }
});

subscriptionsRouter.post("/cancel", requireAuth, async (req, res, next) => {
  try {
    const db = getDbClient();
    const stripe = getStripeClient();

    if (!db || !stripe) {
      return res.status(500).json({ error: "Subscription services are not configured" });
    }

    const subscription = await getUserSubscription(db, req.user.id);

    if (!subscription) {
      return res.status(404).json({ error: "No subscription found for current user" });
    }

    const source = normalizeSource(subscription);

    if (source === "seed") {
      const { error: updateError } = await db
        .from("subscriptions")
        .update({
          status: "canceled",
          cancel_at_period_end: true,
          canceled_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", subscription?.id)
        .eq("user_id", req.user.id);

      if (updateError) {
        return res.status(500).json({ error: updateError.message });
      }

      return res.status(200).json({
        message: "Demo subscription canceled",
        cancelAtPeriodEnd: true,
        mode: "demo",
      });
    }

    if (!subscription?.stripe_subscription_id) {
      return res.status(404).json({ error: "No active Stripe subscription found" });
    }

    const updated = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
      cancel_at_period_end: true,
    });

    await syncSubscriptionFromStripe({
      userId: req.user.id,
      stripeCustomerId: updated.customer,
      stripeSubscription: updated,
      fallbackPlanType: subscription.plan_type,
    });

    return res.status(200).json({
      message: "Subscription will cancel at period end",
      cancelAtPeriodEnd: true,
    });
  } catch (error) {
    return next(error);
  }
});

subscriptionsRouter.post("/resume", requireAuth, async (req, res, next) => {
  try {
    const db = getDbClient();
    const stripe = getStripeClient();

    if (!db || !stripe) {
      return res.status(500).json({ error: "Subscription services are not configured" });
    }

    const subscription = await getUserSubscription(db, req.user.id);

    if (!subscription) {
      return res.status(404).json({ error: "No subscription found for current user" });
    }

    const source = normalizeSource(subscription);

    if (source === "seed") {
      return res.status(400).json({
        error: "Demo subscriptions cannot be resumed in billing portal. Start checkout to upgrade to Stripe.",
      });
    }

    if (!subscription?.stripe_subscription_id) {
      return res.status(404).json({ error: "No Stripe subscription found" });
    }

    const updated = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
      cancel_at_period_end: false,
    });

    await syncSubscriptionFromStripe({
      userId: req.user.id,
      stripeCustomerId: updated.customer,
      stripeSubscription: updated,
      fallbackPlanType: subscription.plan_type,
    });

    return res.status(200).json({
      message: "Subscription resume applied",
      cancelAtPeriodEnd: false,
    });
  } catch (error) {
    return next(error);
  }
});

export default subscriptionsRouter;
