import { Router } from "express";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";

const adminRouter = Router();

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
      .select("user_id,plan_type,status,amount_cents,current_period_end,updated_at")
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

  const role = String(req.body?.role || "").trim().toLowerCase();

  if (!["subscriber", "admin"].includes(role)) {
    return res.status(400).json({ error: "role must be subscriber or admin" });
  }

  const { data, error } = await db
    .from("profiles")
    .update({ role })
    .eq("id", req.params.userId)
    .select("id,full_name,role,updated_at")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ message: "Subscriber role updated", profile: data });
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

adminRouter.get("/payouts", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const payoutStatus = String(req.query.payoutStatus || "").trim().toLowerCase();
  const verificationStatus = String(req.query.verificationStatus || "").trim().toLowerCase();
  const search = String(req.query.search || "").trim().toLowerCase();

  const { data, error } = await db
    .from("winners")
    .select("id,user_id,draw_id,match_tier,prize_cents,payout_status,verification_status,created_at,proof_url,profiles!winners_user_id_fkey(full_name),draws(draw_month)")
    .order("created_at", { ascending: false })
    .limit(500);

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

  return res.status(200).json({ count: items.length, items });
});

adminRouter.get("/reports/monthly", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const month = firstOfMonthFromInput(req.query.month || new Date());

  if (!month) {
    return res.status(400).json({ error: "month must be valid" });
  }

  const nextMonth = nextMonthIso(month);

  const [{ data: draw }, { data: subscribers }, { data: donations, error: donationError }] = await Promise.all([
    db.from("draws").select("id,draw_month,status,draw_mode,jackpot_rollover_cents").eq("draw_month", month).maybeSingle(),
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

export default adminRouter;
