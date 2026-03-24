import { getSupabaseAdminClient } from "../config/supabase.js";
import { env } from "../config/env.js";

function toCents(amountTotal) {
  return Number.isFinite(amountTotal) ? amountTotal : 0;
}

function toIsoDate(unixSeconds) {
  if (!unixSeconds) {
    return null;
  }

  return new Date(unixSeconds * 1000).toISOString();
}

export async function syncSubscriptionFromStripe({
  userId,
  stripeCustomerId,
  stripeSubscription,
  fallbackPlanType,
  checkoutAmountCents,
}) {
  const admin = getSupabaseAdminClient();

  if (!admin) {
    return { synced: false, reason: "missing-admin-client" };
  }

  const priceId = stripeSubscription?.items?.data?.[0]?.price?.id;
  const amount = stripeSubscription?.items?.data?.[0]?.price?.unit_amount;

  let resolvedUserId = userId;

  if (!resolvedUserId && stripeCustomerId) {
    const { data: existing } = await admin
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_customer_id", stripeCustomerId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    resolvedUserId = existing?.user_id || null;
  }

  if (!resolvedUserId) {
    return { synced: false, reason: "missing-user-id-after-resolution", priceId };
  }

  const inferredPlanType =
    priceId === env.stripePriceYearly
      ? "yearly"
      : priceId === env.stripePriceMonthly
        ? "monthly"
        : fallbackPlanType || "monthly";

  const payload = {
    user_id: resolvedUserId,
    stripe_customer_id: stripeCustomerId || null,
    stripe_subscription_id: stripeSubscription?.id || null,
    plan_type: inferredPlanType,
    status: stripeSubscription?.status || "inactive",
    amount_cents: toCents(amount ?? checkoutAmountCents),
    currency: stripeSubscription?.currency || "usd",
    current_period_start: toIsoDate(stripeSubscription?.current_period_start),
    current_period_end: toIsoDate(stripeSubscription?.current_period_end),
    cancel_at_period_end: Boolean(stripeSubscription?.cancel_at_period_end),
    canceled_at: toIsoDate(stripeSubscription?.canceled_at),
    updated_at: new Date().toISOString(),
  };

  const { error } = await admin
    .from("subscriptions")
    .upsert(payload, { onConflict: "stripe_subscription_id" });

  if (error) {
    return { synced: false, reason: error.message, priceId };
  }

  return { synced: true, priceId };
}
