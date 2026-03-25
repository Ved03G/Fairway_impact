import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { evaluateSubscriptionAccess, syncLapsedStatusIfNeeded } from "../services/subscriptionAccess.js";

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

async function getLatestSubscription(db, userId) {
  const { data, error } = await db
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { subscription: null, error: error.message };
  }

  return { subscription: data || null, error: null };
}

export async function requireActiveSubscription(req, res, next) {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { subscription, error } = await getLatestSubscription(db, req.user.id);
  if (error) {
    return res.status(500).json({ error });
  }

  const access = evaluateSubscriptionAccess(subscription);
  await syncLapsedStatusIfNeeded(db, subscription, access);

  if (!access.isActive) {
    return res.status(402).json({
      error: "Active subscription required",
      status: access.effectiveStatus,
      reason: access.reason,
      currentPeriodEnd: subscription?.current_period_end || null,
      cancelAtPeriodEnd: Boolean(subscription?.cancel_at_period_end),
    });
  }

  req.subscription = {
    ...(subscription || {}),
    status: access.effectiveStatus,
  };

  return next();
}