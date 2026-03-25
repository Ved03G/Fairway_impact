import { Router } from "express";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { ensureProfileForUser } from "../services/userProfileSync.js";

const charitiesRouter = Router();

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

function toPercent(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return null;
  }

  return Math.round(number * 100) / 100;
}

async function getFallbackActiveCharity(db) {
  const { data } = await db
    .from("charities")
    .select("id,name,slug,image_url")
    .eq("is_active", true)
    .order("is_featured", { ascending: false })
    .order("name", { ascending: true })
    .limit(1)
    .maybeSingle();

  return data || null;
}

charitiesRouter.get("/", async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  let query = db
    .from("charities")
    .select("id,name,slug,description,image_url,website_url,location,upcoming_events,is_featured")
    .eq("is_active", true)
    .order("is_featured", { ascending: false })
    .order("name", { ascending: true });

  const search = String(req.query.search || "").trim();
  const featured = String(req.query.featured || "").trim().toLowerCase();

  if (search) {
    query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%,location.ilike.%${search}%`);
  }

  if (featured === "true") {
    query = query.eq("is_featured", true);
  }

  const { data, error } = await query;

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({
    count: data.length,
    items: data,
  });
});

charitiesRouter.get("/preference/me", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data, error } = await db
    .from("user_charity_preferences")
    .select("user_id,charity_id,contribution_percent,pending_contribution_percent,updated_at,charities(id,name,slug,image_url,is_active)")
    .eq("user_id", req.user.id)
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data) {
    return res.status(200).json({ preference: null });
  }

  const selectedCharityActive = Boolean(data.charities?.is_active);
  const fallbackCharity = selectedCharityActive ? null : await getFallbackActiveCharity(db);

  const preference = {
    ...data,
    current_contribution_percent: Number(data.contribution_percent || 10),
    next_contribution_percent: Number(data.pending_contribution_percent ?? data.contribution_percent ?? 10),
    selected_charity_active: selectedCharityActive,
    fallback_charity: fallbackCharity,
  };

  return res.status(200).json({ preference });
});

charitiesRouter.post("/preference", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const charityId = req.body?.charityId;
  const contributionPercent = toPercent(req.body?.contributionPercent);

  if (!charityId) {
    return res.status(400).json({ error: "charityId is required" });
  }

  if (contributionPercent === null || contributionPercent < 10 || contributionPercent > 100) {
    return res.status(400).json({ error: "contributionPercent must be between 10 and 100" });
  }

  const profileResult = await ensureProfileForUser(req.user);

  if (!profileResult.ok) {
    return res.status(500).json({ error: `Unable to ensure user profile: ${profileResult.reason}` });
  }

  const { data: charity, error: charityError } = await db
    .from("charities")
    .select("id")
    .eq("id", charityId)
    .eq("is_active", true)
    .single();

  if (charityError || !charity) {
    return res.status(404).json({ error: "Selected charity not found" });
  }

  const { data: existingPreference } = await db
    .from("user_charity_preferences")
    .select("user_id,charity_id,contribution_percent,pending_contribution_percent")
    .eq("user_id", req.user.id)
    .maybeSingle();

  let upsertError = null;
  let message = "Charity preference saved";

  if (!existingPreference) {
    const payload = {
      user_id: req.user.id,
      charity_id: charityId,
      contribution_percent: contributionPercent,
      pending_contribution_percent: null,
      updated_at: new Date().toISOString(),
    };

    ({ error: upsertError } = await db
      .from("user_charity_preferences")
      .upsert(payload, { onConflict: "user_id" }));
  } else {
    const currentPercent = Number(existingPreference.contribution_percent || 10);
    const percentChanged = contributionPercent !== currentPercent;

    const payload = {
      user_id: req.user.id,
      charity_id: charityId,
      contribution_percent: currentPercent,
      pending_contribution_percent: percentChanged ? contributionPercent : null,
      updated_at: new Date().toISOString(),
    };

    if (percentChanged) {
      message = "Contribution update scheduled for next billing cycle";
    }

    ({ error: upsertError } = await db
      .from("user_charity_preferences")
      .upsert(payload, { onConflict: "user_id" }));
  }

  if (upsertError) {
    return res.status(500).json({ error: upsertError.message });
  }

  const { data: latestRaw, error: readError } = await db
    .from("user_charity_preferences")
    .select("user_id,charity_id,contribution_percent,pending_contribution_percent,updated_at,charities(id,name,slug,image_url,is_active)")
    .eq("user_id", req.user.id)
    .single();

  if (readError) {
    return res.status(500).json({ error: readError.message });
  }

  const selectedCharityActive = Boolean(latestRaw.charities?.is_active);
  const fallbackCharity = selectedCharityActive ? null : await getFallbackActiveCharity(db);
  const latest = {
    ...latestRaw,
    current_contribution_percent: Number(latestRaw.contribution_percent || 10),
    next_contribution_percent: Number(latestRaw.pending_contribution_percent ?? latestRaw.contribution_percent ?? 10),
    selected_charity_active: selectedCharityActive,
    fallback_charity: fallbackCharity,
  };

  return res.status(200).json({
    message,
    preference: latest,
  });
});

charitiesRouter.post("/:id/donate", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const amount = Number(req.body?.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "amount must be a positive number" });
  }

  const amountCents = Math.round(amount * 100);
  const note = req.body?.note ? String(req.body.note).trim() : null;

  const profileResult = await ensureProfileForUser(req.user);

  if (!profileResult.ok) {
    return res.status(500).json({ error: `Unable to ensure user profile: ${profileResult.reason}` });
  }

  const { data: charity, error: charityError } = await db
    .from("charities")
    .select("id,name")
    .eq("id", req.params.id)
    .eq("is_active", true)
    .single();

  if (charityError || !charity) {
    return res.status(404).json({ error: "Charity not found" });
  }

  const { data, error } = await db
    .from("independent_donations")
    .insert({
      user_id: req.user.id,
      charity_id: charity.id,
      amount_cents: amountCents,
      currency: "usd",
      note,
      donated_at: new Date().toISOString(),
    })
    .select("id,user_id,charity_id,amount_cents,currency,note,donated_at")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(201).json({
    message: "Donation recorded",
    donation: data,
  });
});

charitiesRouter.get("/donations/me", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data, error } = await db
    .from("independent_donations")
    .select("id,amount_cents,currency,note,donated_at,charities(id,name,slug)")
    .eq("user_id", req.user.id)
    .order("donated_at", { ascending: false })
    .limit(20);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({
    count: data.length,
    items: data,
  });
});

charitiesRouter.get("/donations/me/summary", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const threeMonthStart = new Date(monthStart);
  threeMonthStart.setUTCMonth(threeMonthStart.getUTCMonth() - 2);

  const { data, error } = await db
    .from("independent_donations")
    .select("amount_cents,donated_at")
    .eq("user_id", req.user.id)
    .order("donated_at", { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  const summary = (data || []).reduce(
    (acc, item) => {
      const amountCents = Number(item.amount_cents || 0);
      const donatedAt = new Date(item.donated_at || 0);
      const donatedTime = donatedAt.getTime();

      acc.totalCents += amountCents;
      acc.donationCount += 1;

      if (Number.isFinite(donatedTime)) {
        if (donatedTime >= monthStart.getTime()) {
          acc.monthCents += amountCents;
        }
        if (donatedTime >= threeMonthStart.getTime()) {
          acc.threeMonthCents += amountCents;
        }
      }

      return acc;
    },
    {
      totalCents: 0,
      monthCents: 0,
      threeMonthCents: 0,
      donationCount: 0,
    },
  );

  return res.status(200).json({ summary });
});

charitiesRouter.get("/:id", async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data, error } = await db
    .from("charities")
    .select("id,name,slug,description,image_url,website_url,location,upcoming_events,is_featured")
    .eq("id", req.params.id)
    .eq("is_active", true)
    .single();

  if (error) {
    return res.status(404).json({ error: "Charity not found" });
  }

  return res.status(200).json({ charity: data });
});

export default charitiesRouter;
