function parseDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

export function evaluateSubscriptionAccess(subscription) {
  if (!subscription) {
    return {
      hasSubscription: false,
      isActive: false,
      effectiveStatus: "inactive",
      periodExpired: false,
      reason: "missing-subscription",
    };
  }

  const now = new Date();
  const rawStatus = String(subscription.status || "inactive").toLowerCase();
  const currentPeriodEnd = parseDate(subscription.current_period_end);
  const periodExpired = Boolean(currentPeriodEnd && currentPeriodEnd.getTime() <= now.getTime());
  const cancelAtPeriodEnd = Boolean(subscription.cancel_at_period_end);

  if ((rawStatus === "active" || rawStatus === "trialing") && !periodExpired) {
    return {
      hasSubscription: true,
      isActive: true,
      effectiveStatus: rawStatus,
      periodExpired: false,
      cancelAtPeriodEnd,
      reason: cancelAtPeriodEnd ? "cancel-pending" : "active",
    };
  }

  if (rawStatus === "canceled" && cancelAtPeriodEnd && !periodExpired) {
    return {
      hasSubscription: true,
      isActive: true,
      effectiveStatus: "active",
      periodExpired: false,
      cancelAtPeriodEnd,
      reason: "cancel-pending",
    };
  }

  if (periodExpired) {
    return {
      hasSubscription: true,
      isActive: false,
      effectiveStatus: "lapsed",
      periodExpired: true,
      cancelAtPeriodEnd,
      reason: "period-expired",
    };
  }

  if (["past_due", "unpaid", "incomplete", "incomplete_expired"].includes(rawStatus)) {
    return {
      hasSubscription: true,
      isActive: false,
      effectiveStatus: "past_due",
      periodExpired: false,
      cancelAtPeriodEnd,
      reason: "payment-issue",
    };
  }

  return {
    hasSubscription: true,
    isActive: false,
    effectiveStatus: rawStatus || "inactive",
    periodExpired: false,
    cancelAtPeriodEnd,
    reason: rawStatus || "inactive",
  };
}

export async function syncLapsedStatusIfNeeded(db, subscription, access) {
  if (!db || !subscription?.id || !access?.periodExpired || access.effectiveStatus !== "lapsed") {
    return;
  }

  const currentStatus = String(subscription.status || "").toLowerCase();
  if (currentStatus === "lapsed") {
    return;
  }

  await db
    .from("subscriptions")
    .update({
      status: "lapsed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", subscription.id);
}