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

async function resolveBillingCharityPreference(admin, resolvedUserId) {
  const { data: preference } = await admin
    .from("user_charity_preferences")
    .select("charity_id,contribution_percent,pending_contribution_percent,charities(is_active)")
    .eq("user_id", resolvedUserId)
    .maybeSingle();

  if (!preference?.charity_id) {
    return { preference: null, usedFallback: false, appliedScheduledContribution: false };
  }

  let contributionPercent = Number(preference.contribution_percent || 0);
  const scheduledPercent = Number(preference.pending_contribution_percent);
  let appliedScheduledContribution = false;

  if (
    Number.isFinite(scheduledPercent)
    && scheduledPercent >= 10
    && scheduledPercent <= 100
    && scheduledPercent !== contributionPercent
  ) {
    contributionPercent = scheduledPercent;
    appliedScheduledContribution = true;

    await admin
      .from("user_charity_preferences")
      .update({
        contribution_percent: scheduledPercent,
        pending_contribution_percent: null,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", resolvedUserId);
  }

  const preferredIsActive = Boolean(preference.charities?.is_active);

  if (preferredIsActive) {
    return {
      preference: {
        charity_id: preference.charity_id,
        contribution_percent: contributionPercent,
      },
      usedFallback: false,
      appliedScheduledContribution,
    };
  }

  const { data: fallbackCharity } = await admin
    .from("charities")
    .select("id")
    .eq("is_active", true)
    .order("is_featured", { ascending: false })
    .order("name", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!fallbackCharity?.id) {
    return { preference: null, usedFallback: false, appliedScheduledContribution };
  }

  return {
    preference: {
      charity_id: fallbackCharity.id,
      contribution_percent: contributionPercent,
    },
    usedFallback: true,
    appliedScheduledContribution,
  };
}

async function resolveUserIdFromSubscriptionState(admin, { userId, stripeCustomerId, stripeSubscriptionId }) {
  if (userId) {
    return userId;
  }

  if (stripeSubscriptionId) {
    const { data: bySubscription } = await admin
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_subscription_id", stripeSubscriptionId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (bySubscription?.user_id) {
      return bySubscription.user_id;
    }
  }

  if (stripeCustomerId) {
    const { data: byCustomer } = await admin
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_customer_id", stripeCustomerId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (byCustomer?.user_id) {
      return byCustomer.user_id;
    }
  }

  return null;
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
    source: "stripe",
    stripe_customer_id: stripeCustomerId || null,
    stripe_subscription_id: stripeSubscription?.id || null,
    plan_type: inferredPlanType,
    status: stripeSubscription?.status || "inactive",
    amount_cents: toCents(amount ?? checkoutAmountCents),
    currency: stripeSubscription?.currency || "inr",
    current_period_start: toIsoDate(stripeSubscription?.current_period_start),
    current_period_end: toIsoDate(stripeSubscription?.current_period_end),
    cancel_at_period_end: Boolean(stripeSubscription?.cancel_at_period_end),
    canceled_at: toIsoDate(stripeSubscription?.canceled_at),
    updated_at: new Date().toISOString(),
  };

  let { error } = await admin
    .from("subscriptions")
    .upsert(payload, { onConflict: "stripe_subscription_id" });

  if (error && String(error.message || "").toLowerCase().includes("source")) {
    const legacyPayload = { ...payload };
    delete legacyPayload.source;

    const retry = await admin
      .from("subscriptions")
      .upsert(legacyPayload, { onConflict: "stripe_subscription_id" });

    error = retry.error;
  }

  if (error) {
    return { synced: false, reason: error.message, priceId };
  }

  return { synced: true, priceId };
}

export async function allocateCharityContributionFromInvoice({ invoice, userId }) {
  const admin = getSupabaseAdminClient();

  if (!admin) {
    return { allocated: false, reason: "missing-admin-client" };
  }

  if (!invoice?.id) {
    return { allocated: false, reason: "missing-invoice" };
  }

  const paidAmountCents = toCents(Number(invoice.amount_paid ?? 0));
  if (paidAmountCents <= 0) {
    return { allocated: false, reason: "non-positive-invoice-amount", invoiceId: invoice.id };
  }

  const resolvedUserId = await resolveUserIdFromSubscriptionState(admin, {
    userId,
    stripeCustomerId: invoice.customer || null,
    stripeSubscriptionId: invoice.subscription || null,
  });

  if (!resolvedUserId) {
    return { allocated: false, reason: "missing-user-id-after-resolution", invoiceId: invoice.id };
  }

  const { preference, usedFallback, appliedScheduledContribution } = await resolveBillingCharityPreference(admin, resolvedUserId);

  if (!preference?.charity_id) {
    return { allocated: false, reason: "missing-charity-preference", invoiceId: invoice.id, userId: resolvedUserId };
  }

  const percent = Number(preference.contribution_percent || 0);
  if (!Number.isFinite(percent) || percent <= 0) {
    return { allocated: false, reason: "invalid-contribution-percent", invoiceId: invoice.id, userId: resolvedUserId };
  }

  const amountCents = toCents((paidAmountCents * percent) / 100);
  if (amountCents <= 0) {
    return { allocated: false, reason: "rounded-to-zero", invoiceId: invoice.id, userId: resolvedUserId };
  }

  const invoiceNote = `Stripe invoice allocation: ${invoice.id}`;

  const { data: existing } = await admin
    .from("independent_donations")
    .select("id")
    .eq("user_id", resolvedUserId)
    .eq("note", invoiceNote)
    .maybeSingle();

  if (existing?.id) {
    return { allocated: false, reason: "already-allocated", invoiceId: invoice.id, userId: resolvedUserId };
  }

  const paidAt = toIsoDate(invoice.status_transitions?.paid_at) || new Date().toISOString();

  const { error } = await admin.from("independent_donations").insert({
    user_id: resolvedUserId,
    charity_id: preference.charity_id,
    amount_cents: amountCents,
    currency: invoice.currency || "inr",
    note: invoiceNote,
    donated_at: paidAt,
  });

  if (error) {
    return { allocated: false, reason: error.message, invoiceId: invoice.id, userId: resolvedUserId };
  }

  return {
    allocated: true,
    invoiceId: invoice.id,
    userId: resolvedUserId,
    amountCents,
    contributionPercent: percent,
    usedFallback,
    appliedScheduledContribution,
  };
}
