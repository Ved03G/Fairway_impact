import { Router } from "express";
import { env } from "../config/env.js";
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

stripeRouter.get("/config", (_req, res) => {
  const missing = [];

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

  res.status(200).json({
    stripeReady: hasStripeConfig(),
    pricesReady: Boolean(env.stripePriceMonthly && env.stripePriceYearly),
    webhookReady: Boolean(env.stripeWebhookSecret),
    sandboxMode: env.stripeSecretKey.startsWith("sk_test_"),
    missing,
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
