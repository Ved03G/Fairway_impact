import { Router } from "express";
import { env } from "../config/env.js";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { getStripeClient } from "../config/stripe.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { syncSubscriptionFromStripe } from "../services/subscriptionSync.js";
import { validateScorePayload } from "../utils/scoreValidation.js";

const adminRouter = Router();
const PROOF_BUCKET = "winner-proofs";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

function firstOfMonthFromInput(input) {
  const normalized = new Date(input);

  if (Number.isNaN(normalized.getTime())) {
    return null;
  }

  return new Date(Date.UTC(normalized.getUTCFullYear(), normalized.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

function nextMonthIso(monthIso) {
  const d = new Date(`${monthIso}T00:00:00.000Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function toSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function isLegacyPublicProofUrl(url) {
  if (!url || !env.supabaseUrl) {
    return false;
  }

  try {
    const parsed = new URL(url);
    const expectedHost = new URL(env.supabaseUrl).host;

    return (
      parsed.host === expectedHost
      && parsed.pathname.startsWith("/storage/v1/object/public/winner-proofs/")
    );
  } catch {
    return false;
  }
}

async function attachProofAccessUrls(winners) {
  if (!Array.isArray(winners) || winners.length === 0) {
    return [];
  }

  const admin = getSupabaseAdminClient();

  const signed = await Promise.all(
    winners.map(async (winner) => {
      const raw = String(winner.proof_url || "").trim();

      if (!raw) {
        return { ...winner, proof_access_url: null };
      }

      if (isLegacyPublicProofUrl(raw) || /^https?:\/\//i.test(raw)) {
        return { ...winner, proof_access_url: raw };
      }

      if (!admin) {
        return { ...winner, proof_access_url: null };
      }

      const { data, error } = await admin.storage.from(PROOF_BUCKET).createSignedUrl(raw, SIGNED_URL_TTL_SECONDS);

      if (error) {
        return { ...winner, proof_access_url: null };
      }

      return {
        ...winner,
        proof_access_url: data?.signedUrl || null,
      };
    }),
  );

  return signed;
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
    return { subscription: null, error: error.message };
  }

  return { subscription: data || null, error: null };
}

async function fetchUserScores(db, userId, { ascending = false } = {}) {
  const { data, error } = await db
    .from("scores")
    .select("id,user_id,score,played_at,created_at")
    .eq("user_id", userId)
    .order("played_at", { ascending })
    .order("created_at", { ascending });

  return { items: data || [], error };
}

async function trimUserScoresToLimit(db, userId, limit) {
  const { items, error } = await fetchUserScores(db, userId, { ascending: true });

  if (error) {
    return { removed: 0, error };
  }

  if (items.length <= limit) {
    return { removed: 0, error: null };
  }

  const overflow = items.slice(0, items.length - limit).map((row) => row.id);

  const { error: deleteError } = await db.from("scores").delete().in("id", overflow).eq("user_id", userId);

  return { removed: overflow.length, error: deleteError || null };
}

adminRouter.get("/subscribers/:userId/scores", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { items, error } = await fetchUserScores(db, req.params.userId, { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ count: items.length, items });
});

adminRouter.patch("/subscribers/:userId/scores/:scoreId", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const validation = validateScorePayload(req.body || {});

  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const { data: updated, error: updateError } = await db
    .from("scores")
    .update({
      score: validation.value.score,
      played_at: validation.value.playedAt,
    })
    .eq("id", req.params.scoreId)
    .eq("user_id", req.params.userId)
    .select("id,user_id,score,played_at,created_at")
    .maybeSingle();

  if (updateError) {
    return res.status(500).json({ error: updateError.message });
  }

  if (!updated) {
    return res.status(404).json({ error: "Score not found for this subscriber" });
  }

  const trimResult = await trimUserScoresToLimit(db, req.params.userId, 5);

  if (trimResult.error) {
    return res.status(500).json({ error: trimResult.error.message });
  }

  const { items, error: listError } = await fetchUserScores(db, req.params.userId, { ascending: false });

  if (listError) {
    return res.status(500).json({ error: listError.message });
  }

  return res.status(200).json({ message: "Score updated", items: items.slice(0, 5) });
});

adminRouter.delete("/subscribers/:userId/scores/:scoreId", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { error: deleteError } = await db
    .from("scores")
    .delete()
    .eq("id", req.params.scoreId)
    .eq("user_id", req.params.userId);

  if (deleteError) {
    return res.status(500).json({ error: deleteError.message });
  }

  const { items, error: listError } = await fetchUserScores(db, req.params.userId, { ascending: false });

  if (listError) {
    return res.status(500).json({ error: listError.message });
  }

  return res.status(200).json({ message: "Score deleted", items: items.slice(0, 5) });
});

adminRouter.get("/subscribers", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const search = String(req.query.search || "").trim().toLowerCase();
  const role = String(req.query.role || "").trim().toLowerCase();
  const subscriptionStatus = String(req.query.subscriptionStatus || "").trim().toLowerCase();

  const [{ data: profiles, error: profilesError }, { data: subscriptions, error: subsError }] = await Promise.all([
    db.from("profiles").select("id,full_name,role,created_at,updated_at").order("created_at", { ascending: false }).limit(500),
    db
      .from("subscriptions")
      .select("user_id,plan_type,status,amount_cents,current_period_end,cancel_at_period_end,stripe_customer_id,stripe_subscription_id,updated_at")
      .order("updated_at", { ascending: false })
      .limit(2000),
  ]);

  if (profilesError || subsError) {
    return res.status(500).json({ error: profilesError?.message || subsError?.message });
  }

  const latestSubByUser = new Map();
  (subscriptions || []).forEach((row) => {
    if (!latestSubByUser.has(row.user_id)) {
      latestSubByUser.set(row.user_id, row);
    }
  });

  let items = (profiles || []).map((profile) => ({
    ...profile,
    subscription: latestSubByUser.get(profile.id) || null,
  }));

  if (role === "subscriber" || role === "admin") {
    items = items.filter((item) => item.role === role);
  }

  if (subscriptionStatus) {
    items = items.filter((item) => (item.subscription?.status || "none") === subscriptionStatus);
  }

  if (search) {
    items = items.filter((item) => {
      const name = String(item.full_name || "").toLowerCase();
      const id = String(item.id || "").toLowerCase();
      return name.includes(search) || id.includes(search);
    });
  }

  return res.status(200).json({ count: items.length, items });
});

adminRouter.patch("/subscribers/:userId", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const updates = {};

  if (typeof req.body?.role === "string") {
    const role = String(req.body.role).trim().toLowerCase();

    if (!["subscriber", "admin"].includes(role)) {
      return res.status(400).json({ error: "role must be subscriber or admin" });
    }

    updates.role = role;
  }

  if (typeof req.body?.fullName === "string") {
    const fullName = String(req.body.fullName).trim();
    updates.full_name = fullName || null;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No valid fields to update" });
  }

  const { data, error } = await db
    .from("profiles")
    .update(updates)
    .eq("id", req.params.userId)
    .select("id,full_name,role,updated_at")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ message: "Subscriber updated", profile: data });
});

adminRouter.post("/subscribers/:userId/subscription/cancel", requireAuth, requireAdmin, async (req, res) => {
  try {
    const db = getDbClient();
    const stripe = getStripeClient();

    if (!db || !stripe) {
      return res.status(500).json({ error: "Subscription services are not configured" });
    }

    const { subscription, error: subscriptionError } = await getUserSubscription(db, req.params.userId);

    if (subscriptionError) {
      return res.status(500).json({ error: subscriptionError });
    }

    if (!subscription?.stripe_subscription_id) {
      return res.status(404).json({ error: "No Stripe subscription found for this user" });
    }

    const updated = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
      cancel_at_period_end: true,
    });

    await syncSubscriptionFromStripe({
      userId: req.params.userId,
      stripeCustomerId: updated.customer,
      stripeSubscription: updated,
      fallbackPlanType: subscription.plan_type,
    });

    return res.status(200).json({
      message: "Subscription set to cancel at period end",
      cancelAtPeriodEnd: true,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to cancel subscription" });
  }
});

adminRouter.post("/subscribers/:userId/subscription/resume", requireAuth, requireAdmin, async (req, res) => {
  try {
    const db = getDbClient();
    const stripe = getStripeClient();

    if (!db || !stripe) {
      return res.status(500).json({ error: "Subscription services are not configured" });
    }

    const { subscription, error: subscriptionError } = await getUserSubscription(db, req.params.userId);

    if (subscriptionError) {
      return res.status(500).json({ error: subscriptionError });
    }

    if (!subscription?.stripe_subscription_id) {
      return res.status(404).json({ error: "No Stripe subscription found for this user" });
    }

    const updated = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
      cancel_at_period_end: false,
    });

    await syncSubscriptionFromStripe({
      userId: req.params.userId,
      stripeCustomerId: updated.customer,
      stripeSubscription: updated,
      fallbackPlanType: subscription.plan_type,
    });

    return res.status(200).json({
      message: "Subscription renewal resumed",
      cancelAtPeriodEnd: false,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to resume subscription" });
  }
});

adminRouter.post("/subscribers/:userId/subscription/switch-plan", requireAuth, requireAdmin, async (req, res) => {
  try {
    const db = getDbClient();
    const stripe = getStripeClient();

    if (!db || !stripe) {
      return res.status(500).json({ error: "Subscription services are not configured" });
    }

    const planType = String(req.body?.planType || "").trim().toLowerCase();

    if (!["monthly", "yearly"].includes(planType)) {
      return res.status(400).json({ error: "planType must be monthly or yearly" });
    }

    const targetPriceId = planType === "yearly" ? env.stripePriceYearly : env.stripePriceMonthly;

    if (!targetPriceId) {
      return res.status(500).json({ error: `Missing Stripe price for ${planType}` });
    }

    const { subscription, error: subscriptionError } = await getUserSubscription(db, req.params.userId);

    if (subscriptionError) {
      return res.status(500).json({ error: subscriptionError });
    }

    if (!subscription?.stripe_subscription_id) {
      return res.status(404).json({ error: "No Stripe subscription found for this user" });
    }

    const current = await stripe.subscriptions.retrieve(subscription.stripe_subscription_id);
    const subscriptionItemId = current?.items?.data?.[0]?.id;

    if (!subscriptionItemId) {
      return res.status(500).json({ error: "Unable to resolve Stripe subscription item" });
    }

    const updated = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
      items: [{ id: subscriptionItemId, price: targetPriceId }],
      cancel_at_period_end: false,
      proration_behavior: "create_prorations",
    });

    await syncSubscriptionFromStripe({
      userId: req.params.userId,
      stripeCustomerId: updated.customer,
      stripeSubscription: updated,
      fallbackPlanType: planType,
    });

    return res.status(200).json({
      message: `Subscription switched to ${planType}`,
      planType,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to switch plan" });
  }
});

adminRouter.get("/charities", requireAuth, requireAdmin, async (_req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data, error } = await db
    .from("charities")
    .select("id,name,slug,description,image_url,website_url,location,is_featured,is_active,upcoming_events,updated_at")
    .order("is_featured", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ count: data?.length || 0, items: data || [] });
});

adminRouter.get("/charities/contributions", requireAuth, requireAdmin, async (_req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const threeMonthStart = new Date(monthStart);
  threeMonthStart.setUTCMonth(threeMonthStart.getUTCMonth() - 2);

  const { data: donations, error } = await db
    .from("independent_donations")
    .select("charity_id,amount_cents,donated_at,charities(name)")
    .order("donated_at", { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  const byCharity = new Map();

  (donations || []).forEach((item) => {
    const charityId = item.charity_id;
    const amountCents = Number(item.amount_cents || 0);
    const donatedAt = new Date(item.donated_at || 0);
    const donatedTime = donatedAt.getTime();

    const current = byCharity.get(charityId) || {
      charityId,
      charityName: item.charities?.name || "Unknown charity",
      allTimeCents: 0,
      monthCents: 0,
      quarterCents: 0,
      donationCount: 0,
    };

    current.allTimeCents += amountCents;
    current.donationCount += 1;

    if (Number.isFinite(donatedTime)) {
      if (donatedTime >= monthStart.getTime()) {
        current.monthCents += amountCents;
      }
      if (donatedTime >= threeMonthStart.getTime()) {
        current.quarterCents += amountCents;
      }
    }

    byCharity.set(charityId, current);
  });

  const items = [...byCharity.values()].sort((a, b) => b.allTimeCents - a.allTimeCents);

  return res.status(200).json({
    count: items.length,
    totals: {
      allTimeCents: items.reduce((sum, item) => sum + item.allTimeCents, 0),
      monthCents: items.reduce((sum, item) => sum + item.monthCents, 0),
      quarterCents: items.reduce((sum, item) => sum + item.quarterCents, 0),
      donationCount: items.reduce((sum, item) => sum + item.donationCount, 0),
    },
    items,
  });
});

adminRouter.post("/charities", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const name = String(req.body?.name || "").trim();
  const slugInput = String(req.body?.slug || "").trim();

  if (!name) {
    return res.status(400).json({ error: "name is required" });
  }

  const slug = toSlug(slugInput || name);

  if (!slug) {
    return res.status(400).json({ error: "slug is required" });
  }

  const payload = {
    name,
    slug,
    description: req.body?.description ? String(req.body.description).trim() : null,
    image_url: req.body?.imageUrl ? String(req.body.imageUrl).trim() : null,
    website_url: req.body?.websiteUrl ? String(req.body.websiteUrl).trim() : null,
    location: req.body?.location ? String(req.body.location).trim() : null,
    is_featured: Boolean(req.body?.isFeatured),
    is_active: req.body?.isActive === false ? false : true,
    upcoming_events: Array.isArray(req.body?.upcomingEvents) ? req.body.upcomingEvents : [],
  };

  const { data, error } = await db.from("charities").insert(payload).select("*").single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(201).json({ message: "Charity created", charity: data });
});

adminRouter.patch("/charities/:id", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const updates = {};

  if (typeof req.body?.name === "string") {
    updates.name = req.body.name.trim();
  }

  if (typeof req.body?.slug === "string") {
    updates.slug = toSlug(req.body.slug);
  }

  if (typeof req.body?.description === "string" || req.body?.description === null) {
    updates.description = req.body.description ? String(req.body.description).trim() : null;
  }

  if (typeof req.body?.imageUrl === "string" || req.body?.imageUrl === null) {
    updates.image_url = req.body.imageUrl ? String(req.body.imageUrl).trim() : null;
  }

  if (typeof req.body?.websiteUrl === "string" || req.body?.websiteUrl === null) {
    updates.website_url = req.body.websiteUrl ? String(req.body.websiteUrl).trim() : null;
  }

  if (typeof req.body?.location === "string" || req.body?.location === null) {
    updates.location = req.body.location ? String(req.body.location).trim() : null;
  }

  if (typeof req.body?.isFeatured === "boolean") {
    updates.is_featured = req.body.isFeatured;
  }

  if (typeof req.body?.isActive === "boolean") {
    updates.is_active = req.body.isActive;
  }

  if (Array.isArray(req.body?.upcomingEvents)) {
    updates.upcoming_events = req.body.upcomingEvents;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No valid fields to update" });
  }

  const { data, error } = await db.from("charities").update(updates).eq("id", req.params.id).select("*").single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ message: "Charity updated", charity: data });
});

adminRouter.delete("/charities/:id", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data: charity } = await db.from("charities").select("id,name").eq("id", req.params.id).maybeSingle();

  if (!charity?.id) {
    return res.status(404).json({ error: "Charity not found" });
  }

  const { error } = await db
    .from("charities")
    .update({ is_active: false, is_featured: false, updated_at: new Date().toISOString() })
    .eq("id", req.params.id);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ message: "Charity deactivated", charityId: charity.id });
});

adminRouter.get("/payouts", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const payoutStatus = String(req.query.payoutStatus || "").trim().toLowerCase();
  const verificationStatus = String(req.query.verificationStatus || "").trim().toLowerCase();
  const search = String(req.query.search || "").trim().toLowerCase();
  const month = req.query.month ? firstOfMonthFromInput(req.query.month) : null;

  if (req.query.month && !month) {
    return res.status(400).json({ error: "month must be valid" });
  }

  let drawIdForMonth = null;
  if (month) {
    const { data: drawForMonth, error: drawError } = await db
      .from("draws")
      .select("id")
      .eq("draw_month", month)
      .maybeSingle();

    if (drawError) {
      return res.status(500).json({ error: drawError.message });
    }

    if (!drawForMonth?.id) {
      return res.status(200).json({ count: 0, items: [] });
    }

    drawIdForMonth = drawForMonth.id;
  }

  let winnersQuery = db
    .from("winners")
    .select("id,user_id,draw_id,match_tier,prize_cents,payout_status,verification_status,rejection_reason,reviewed_at,created_at,proof_url,profiles!winners_user_id_fkey(full_name),draws(draw_month)")
    .order("created_at", { ascending: false })
    .limit(500);

  if (drawIdForMonth) {
    winnersQuery = winnersQuery.eq("draw_id", drawIdForMonth);
  }

  const { data, error } = await winnersQuery;

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  let items = data || [];

  if (["pending", "paid"].includes(payoutStatus)) {
    items = items.filter((item) => item.payout_status === payoutStatus);
  }

  if (["pending", "approved", "rejected"].includes(verificationStatus)) {
    items = items.filter((item) => item.verification_status === verificationStatus);
  }

  if (search) {
    items = items.filter((item) => {
      const fullName = String(item.profiles?.full_name || "").toLowerCase();
      const userId = String(item.user_id || "").toLowerCase();
      return fullName.includes(search) || userId.includes(search);
    });
  }

  items = await attachProofAccessUrls(items);

  return res.status(200).json({ count: items.length, items });
});

adminRouter.get("/reports/monthly", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const requestedMonth = req.query.month ? firstOfMonthFromInput(req.query.month) : null;
  let month = null;

  if (requestedMonth) {
    month = requestedMonth;
  } else {
    const { data: latestPublished, error: latestPublishedError } = await db
      .from("draws")
      .select("draw_month")
      .eq("status", "published")
      .order("draw_month", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestPublishedError) {
      return res.status(500).json({ error: latestPublishedError.message });
    }

    month = latestPublished?.draw_month || firstOfMonthFromInput(new Date());
  }

  if (!month) {
    return res.status(400).json({ error: "month must be valid" });
  }

  let { data: draw, error: drawError } = await db
    .from("draws")
    .select("id,draw_month,status,draw_mode,jackpot_rollover_cents")
    .eq("draw_month", month)
    .maybeSingle();

  if (drawError) {
    return res.status(500).json({ error: drawError.message });
  }

  // If a month was provided but has no draw, resolve reports to the latest published draw month
  // so admin analytics always surfaces meaningful DB-backed data.
  if (!draw) {
    const { data: latestPublished, error: latestPublishedError } = await db
      .from("draws")
      .select("id,draw_month,status,draw_mode,jackpot_rollover_cents")
      .eq("status", "published")
      .order("draw_month", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestPublishedError) {
      return res.status(500).json({ error: latestPublishedError.message });
    }

    if (latestPublished?.draw_month) {
      draw = latestPublished;
      month = latestPublished.draw_month;
    }
  }

  const nextMonth = nextMonthIso(month);

  const [{ data: subscribers }, { data: donations, error: donationError }] = await Promise.all([
    db
      .from("subscriptions")
      .select("user_id,status,updated_at")
      .in("status", ["active", "trialing"])
      .order("updated_at", { ascending: false }),
    db
      .from("independent_donations")
      .select("id,charity_id,amount_cents,donated_at,charities(name)")
      .gte("donated_at", `${month}T00:00:00.000Z`)
      .lt("donated_at", `${nextMonth}T00:00:00.000Z`),
  ]);

  if (donationError) {
    return res.status(500).json({ error: donationError.message });
  }

  const latestByUser = new Map();
  (subscribers || []).forEach((row) => {
    if (!latestByUser.has(row.user_id)) {
      latestByUser.set(row.user_id, row);
    }
  });

  const activeSubscribers = [...latestByUser.values()].length;

  let prizePool = null;
  let winners = [];

  if (draw?.id) {
    const [{ data: pool }, { data: winnerRows }] = await Promise.all([
      db.from("prize_pools").select("*").eq("draw_id", draw.id).maybeSingle(),
      db.from("winners").select("id,match_tier,prize_cents,payout_status,verification_status").eq("draw_id", draw.id),
    ]);

    prizePool = pool || null;
    winners = winnerRows || [];
  }

  const paidCount = winners.filter((item) => item.payout_status === "paid").length;
  const pendingPayoutCount = winners.filter((item) => item.payout_status === "pending").length;
  const pendingVerificationCount = winners.filter((item) => item.verification_status === "pending").length;

  const donationByCharity = new Map();
  (donations || []).forEach((item) => {
    const key = item.charity_id;
    const current = donationByCharity.get(key) || {
      charityId: key,
      charityName: item.charities?.name || "Unknown charity",
      amountCents: 0,
      count: 0,
    };
    current.amountCents += Number(item.amount_cents || 0);
    current.count += 1;
    donationByCharity.set(key, current);
  });

  const charityTotals = [...donationByCharity.values()].sort((a, b) => b.amountCents - a.amountCents);

  return res.status(200).json({
    requestedMonth: requestedMonth || null,
    resolvedMonth: month,
    month,
    summary: {
      activeSubscribers,
      drawStatus: draw?.status || "not_created",
      totalPoolCents: Number(prizePool?.subscription_pool_cents || 0),
      tier5Cents: Number(prizePool?.tier_5_cents || 0),
      tier4Cents: Number(prizePool?.tier_4_cents || 0),
      tier3Cents: Number(prizePool?.tier_3_cents || 0),
      rolloverInCents: Number(prizePool?.rollover_in_cents || 0),
      rolloverOutCents: Number(prizePool?.rollover_out_cents || 0),
      winnerCount: winners.length,
      paidCount,
      pendingPayoutCount,
      pendingVerificationCount,
      independentDonationTotalCents: charityTotals.reduce((sum, item) => sum + item.amountCents, 0),
    },
    draw: draw || null,
    prizePool: prizePool || null,
    winners,
    charityTotals,
  });
});

adminRouter.get("/activity-summary", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const [
    { count: drawsPublishedByAdmin, error: drawsError },
    { count: winnersReviewedByAdmin, error: reviewedError },
    { count: paidWinnersTotal, error: paidError },
  ] = await Promise.all([
    db
      .from("draws")
      .select("id", { head: true, count: "exact" })
      .eq("status", "published")
      .eq("created_by", req.user.id),
    db
      .from("winners")
      .select("id", { head: true, count: "exact" })
      .eq("reviewed_by", req.user.id),
    db
      .from("winners")
      .select("id", { head: true, count: "exact" })
      .eq("payout_status", "paid"),
  ]);

  if (drawsError || reviewedError || paidError) {
    return res.status(500).json({ error: drawsError?.message || reviewedError?.message || paidError?.message });
  }

  return res.status(200).json({
    summary: {
      drawsPublishedByAdmin: Number(drawsPublishedByAdmin || 0),
      winnersReviewedByAdmin: Number(winnersReviewedByAdmin || 0),
      paidWinnersTotal: Number(paidWinnersTotal || 0),
    },
  });
});

adminRouter.get("/alerts", requireAuth, requireAdmin, async (_req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const [
    { count: pendingVerificationCount, error: verificationError },
    { count: pendingPayoutCount, error: payoutError },
    { data: subscriptions, error: subscriptionsError },
  ] = await Promise.all([
    db
      .from("winners")
      .select("id", { head: true, count: "exact" })
      .eq("verification_status", "pending")
      .not("proof_url", "is", null),
    db
      .from("winners")
      .select("id", { head: true, count: "exact" })
      .eq("verification_status", "approved")
      .eq("payout_status", "pending"),
    db
      .from("subscriptions")
      .select("user_id,status,updated_at")
      .order("updated_at", { ascending: false })
      .limit(2500),
  ]);

  if (verificationError || payoutError || subscriptionsError) {
    return res.status(500).json({ error: verificationError?.message || payoutError?.message || subscriptionsError?.message });
  }

  const latestSubscriptionByUser = new Map();
  (subscriptions || []).forEach((row) => {
    if (!latestSubscriptionByUser.has(row.user_id)) {
      latestSubscriptionByUser.set(row.user_id, row);
    }
  });

  const failedPaymentStatuses = new Set(["past_due", "incomplete", "lapsed"]);
  const failedPaymentsCount = [...latestSubscriptionByUser.values()].filter((sub) => failedPaymentStatuses.has(String(sub.status || "").toLowerCase())).length;

  return res.status(200).json({
    alerts: {
      pendingVerificationCount: Number(pendingVerificationCount || 0),
      pendingPayoutCount: Number(pendingPayoutCount || 0),
      failedPaymentsCount: Number(failedPaymentsCount || 0),
    },
  });
});

adminRouter.get("/activity", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const limitValue = Math.min(20, Math.max(5, Number(req.query.limit || 10) || 10));

  const [
    { data: recentWinners, error: winnersError },
    { data: recentUsers, error: usersError },
    { data: recentCharities, error: charitiesError },
    { data: recentDraws, error: drawsError },
  ] = await Promise.all([
    db
      .from("winners")
      .select("id,match_tier,prize_cents,created_at,draw_id,profiles!winners_user_id_fkey(full_name),draws(draw_month,published_at)")
      .order("created_at", { ascending: false })
      .limit(limitValue),
    db
      .from("profiles")
      .select("id,full_name,created_at")
      .order("created_at", { ascending: false })
      .limit(limitValue),
    db
      .from("charities")
      .select("id,name,created_at")
      .order("created_at", { ascending: false })
      .limit(limitValue),
    db
      .from("draws")
      .select("id,draw_month,published_at,status")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(limitValue),
  ]);

  if (winnersError || usersError || charitiesError || drawsError) {
    return res.status(500).json({ error: winnersError?.message || usersError?.message || charitiesError?.message || drawsError?.message });
  }

  const activities = [];

  (recentWinners || []).forEach((winner) => {
    const drawMonthLabel = winner.draws?.draw_month
      ? new Date(winner.draws.draw_month).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
      : "Unknown month";
    const occurredAt = winner.draws?.published_at || winner.created_at;

    activities.push({
      id: `winner-${winner.id}`,
      type: "winner",
      message: `${winner.profiles?.full_name || "A player"} won ₹${(Number(winner.prize_cents || 0) / 100).toFixed(2)} in ${drawMonthLabel} (${winner.match_tier}-match)`,
      createdAt: occurredAt,
    });
  });

  (recentUsers || []).forEach((profile) => {
    activities.push({
      id: `user-${profile.id}`,
      type: "user",
      message: `${profile.full_name || "New user"} registered`,
      createdAt: profile.created_at,
    });
  });

  (recentCharities || []).forEach((charity) => {
    activities.push({
      id: `charity-${charity.id}`,
      type: "charity",
      message: `Charity "${charity.name}" added`,
      createdAt: charity.created_at,
    });
  });

  (recentDraws || []).forEach((draw) => {
    const monthLabel = draw.draw_month ? new Date(draw.draw_month).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : "Unknown month";
    activities.push({
      id: `draw-${draw.id}`,
      type: "draw",
      message: `Draw published (${monthLabel})`,
      createdAt: draw.published_at,
    });
  });

  const items = activities
    .filter((item) => item.createdAt)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limitValue);

  return res.status(200).json({ count: items.length, items });
});

export default adminRouter;
