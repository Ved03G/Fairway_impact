import { Router } from "express";
import { env } from "../config/env.js";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { runDraw } from "../services/drawEngine.js";

const drawsRouter = Router();
const PROOF_BUCKET = "winner-proofs";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

function firstOfMonthFromInput(input) {
  if (!input) {
    return null;
  }

  const normalized = new Date(input);
  if (Number.isNaN(normalized.getTime())) {
    return null;
  }

  return new Date(Date.UTC(normalized.getUTCFullYear(), normalized.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

async function getDrawById(db, drawId) {
  const { data, error } = await db
    .from("draws")
    .select("id,draw_month,draw_mode,status,drawn_numbers,published_at,simulated_at,jackpot_rollover_cents")
    .eq("id", drawId)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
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

function isValidProofPathForWinner(path, userId, winnerId) {
  if (!path || !userId || !winnerId) {
    return false;
  }

  return path.startsWith(`${userId}/${winnerId}/`) && !path.includes("..");
}

function firstOfMonthIso(input) {
  const month = firstOfMonthFromInput(input);

  if (!month) {
    return null;
  }

  return month;
}

function buildOutcomeSummary({ winnerCounts, prizePool }) {
  const match5 = Number(winnerCounts?.match5 || 0);
  const match4 = Number(winnerCounts?.match4 || 0);
  const match3 = Number(winnerCounts?.match3 || 0);
  const totalWinners = match5 + match4 + match3;
  const rolloverOutCents = Number(prizePool?.rollover_out_cents || 0);
  const jackpotRolledOver = match5 === 0 && rolloverOutCents > 0;
  const noWinners = totalWinners === 0;
  const onlyThreeMatchWinners = match3 > 0 && match4 === 0 && match5 === 0;

  let message = "Draw completed.";

  if (noWinners) {
    message = "No winners this month. Jackpot increased for next draw.";
  } else if (onlyThreeMatchWinners) {
    message = "Only 3-match winners this month. Jackpot rolled over.";
  } else if (jackpotRolledOver) {
    message = "No 5-match winner this month. Jackpot rolled over to next draw.";
  }

  return {
    totalWinners,
    noWinners,
    onlyThreeMatchWinners,
    jackpotRolledOver,
    rolloverOutCents,
    message,
  };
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

      if (isLegacyPublicProofUrl(raw)) {
        return { ...winner, proof_access_url: raw };
      }

      if (/^https?:\/\//i.test(raw)) {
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

drawsRouter.get("/public/latest", async (_req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data: draw, error: drawError } = await db
    .from("draws")
    .select("id,draw_month,draw_mode,status,drawn_numbers,published_at")
    .eq("status", "published")
    .order("draw_month", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (drawError) {
    return res.status(500).json({ error: drawError.message });
  }

  if (!draw) {
    return res.status(200).json({ draw: null, prizePool: null, winners: [], winnerCounts: { match5: 0, match4: 0, match3: 0 } });
  }

  const [{ data: winners }, { data: prizePool }] = await Promise.all([
    db
      .from("winners")
      .select("id,match_tier,prize_cents,payout_status,verification_status,profiles!winners_user_id_fkey(full_name)")
      .eq("draw_id", draw.id)
      .order("match_tier", { ascending: false }),
    db
      .from("prize_pools")
      .select("*")
      .eq("draw_id", draw.id)
      .maybeSingle(),
  ]);

  const list = winners || [];
  const winnerCounts = {
    match5: list.filter((item) => item.match_tier === 5).length,
    match4: list.filter((item) => item.match_tier === 4).length,
    match3: list.filter((item) => item.match_tier === 3).length,
  };

  const outcome = buildOutcomeSummary({ winnerCounts, prizePool: prizePool || null });

  return res.status(200).json({ draw, prizePool: prizePool || null, winners: list, winnerCounts, outcome });
});

drawsRouter.get("/me", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const [{ data: entries, error: entriesError }, { data: winners, error: winnersError }, { data: upcomingDraw }, { data: latestPublishedDraw }] =
    await Promise.all([
      db
        .from("draw_entries")
        .select("draw_id,matched_count,eligible,draws(draw_month,status)")
        .eq("user_id", req.user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      db
        .from("winners")
        .select("id,draw_id,match_tier,prize_cents,payout_status,verification_status,rejection_reason,proof_url,draws(draw_month)")
        .eq("user_id", req.user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      db
        .from("draws")
        .select("id,draw_month,status")
        .in("status", ["draft", "simulated"])
        .order("draw_month", { ascending: true })
        .limit(1)
        .maybeSingle(),
      db
        .from("draws")
        .select("id,draw_month,status,drawn_numbers,jackpot_rollover_cents")
        .eq("status", "published")
        .order("draw_month", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  if (entriesError || winnersError) {
    return res.status(500).json({ error: entriesError?.message || winnersError?.message });
  }

  const winnersWithUrls = await attachProofAccessUrls(winners || []);

  const drawIds = [...new Set((winnersWithUrls || []).map((item) => item.draw_id).filter(Boolean))];
  let tierCountsByDraw = new Map();

  if (drawIds.length > 0) {
    const { data: relatedWinners } = await db
      .from("winners")
      .select("draw_id,match_tier")
      .in("draw_id", drawIds);

    tierCountsByDraw = (relatedWinners || []).reduce((map, row) => {
      const key = `${row.draw_id}:${row.match_tier}`;
      map.set(key, (map.get(key) || 0) + 1);
      return map;
    }, new Map());
  }

  const enrichedWinnings = winnersWithUrls.map((winner) => ({
    ...winner,
    shared_with_count: tierCountsByDraw.get(`${winner.draw_id}:${winner.match_tier}`) || 1,
  }));

  const totalWonCents = enrichedWinnings.reduce((sum, winner) => sum + Number(winner.prize_cents || 0), 0);

  let latestPrizePool = null;
  let latestWinnerCounts = { match5: 0, match4: 0, match3: 0 };
  let latestOutcome = null;

  if (latestPublishedDraw?.id) {
    const [{ data: poolData }, { data: latestWinners }] = await Promise.all([
      db
        .from("prize_pools")
        .select("*")
        .eq("draw_id", latestPublishedDraw.id)
        .maybeSingle(),
      db
        .from("winners")
        .select("match_tier")
        .eq("draw_id", latestPublishedDraw.id),
    ]);

    latestPrizePool = poolData || null;
    latestWinnerCounts = {
      match5: (latestWinners || []).filter((item) => item.match_tier === 5).length,
      match4: (latestWinners || []).filter((item) => item.match_tier === 4).length,
      match3: (latestWinners || []).filter((item) => item.match_tier === 3).length,
    };
    latestOutcome = buildOutcomeSummary({ winnerCounts: latestWinnerCounts, prizePool: latestPrizePool });
  }

  return res.status(200).json({
    participation: {
      drawsEntered: entries?.length || 0,
      upcomingDraw: upcomingDraw || null,
    },
    winnings: {
      totalWonCents,
      items: enrichedWinnings,
    },
    entries: entries || [],
    latestPublished: latestPublishedDraw || null,
    latestPrizePool,
    latestWinnerCounts,
    latestOutcome,
  });
});

drawsRouter.get("/admin/overview", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const month = firstOfMonthFromInput(req.query.month);
  const payoutStatus = String(req.query.payoutStatus || "").toLowerCase();
  const verificationStatus = String(req.query.verificationStatus || "").toLowerCase();
  const search = String(req.query.search || "").trim().toLowerCase();

  // Default to latest published draw so admin views (especially winners) do not land on an empty draft month.
  if (!month) {
    const { data: latestPublished, error: publishedError } = await db
      .from("draws")
      .select("id,draw_month,draw_mode,status,drawn_numbers,published_at,simulated_at,jackpot_rollover_cents")
      .eq("status", "published")
      .order("draw_month", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (publishedError) {
      return res.status(500).json({ error: publishedError.message });
    }

    if (latestPublished?.id) {
      const [{ data: prizePool }, { data: winners }] = await Promise.all([
        db
          .from("prize_pools")
          .select("*")
          .eq("draw_id", latestPublished.id)
          .maybeSingle(),
        db
          .from("winners")
          .select("id,user_id,match_tier,prize_cents,payout_status,verification_status,rejection_reason,proof_url,profiles!winners_user_id_fkey(full_name)")
          .eq("draw_id", latestPublished.id)
          .order("match_tier", { ascending: false }),
      ]);

      let filteredWinners = winners || [];

      if (["pending", "paid"].includes(payoutStatus)) {
        filteredWinners = filteredWinners.filter((item) => item.payout_status === payoutStatus);
      }

      if (["pending", "approved", "rejected"].includes(verificationStatus)) {
        filteredWinners = filteredWinners.filter((item) => item.verification_status === verificationStatus);
      }

      if (search) {
        filteredWinners = filteredWinners.filter((item) => {
          const fullName = String(item.profiles?.full_name || "").toLowerCase();
          const userId = String(item.user_id || "").toLowerCase();
          return fullName.includes(search) || userId.includes(search);
        });
      }

      const winnersWithUrls = await attachProofAccessUrls(filteredWinners);
      return res.status(200).json({ draw: latestPublished, prizePool: prizePool || null, winners: winnersWithUrls });
    }
  }

  let drawQuery = db
    .from("draws")
    .select("id,draw_month,draw_mode,status,drawn_numbers,published_at,simulated_at,jackpot_rollover_cents")
    .order("draw_month", { ascending: false })
    .limit(1);

  if (month) {
    drawQuery = db
      .from("draws")
      .select("id,draw_month,draw_mode,status,drawn_numbers,published_at,simulated_at,jackpot_rollover_cents")
      .eq("draw_month", month)
      .limit(1);
  }

  const { data: draw, error: drawError } = await drawQuery.maybeSingle();

  if (drawError) {
    return res.status(500).json({ error: drawError.message });
  }

  if (!draw) {
    return res.status(200).json({ draw: null, prizePool: null, winners: [] });
  }

  const [{ data: prizePool }, { data: winners }] = await Promise.all([
    db
      .from("prize_pools")
      .select("*")
      .eq("draw_id", draw.id)
      .maybeSingle(),
    db
      .from("winners")
      .select("id,user_id,match_tier,prize_cents,payout_status,verification_status,rejection_reason,proof_url,profiles!winners_user_id_fkey(full_name)")
      .eq("draw_id", draw.id)
      .order("match_tier", { ascending: false }),
  ]);

  let filteredWinners = winners || [];

  if (["pending", "paid"].includes(payoutStatus)) {
    filteredWinners = filteredWinners.filter((item) => item.payout_status === payoutStatus);
  }

  if (["pending", "approved", "rejected"].includes(verificationStatus)) {
    filteredWinners = filteredWinners.filter((item) => item.verification_status === verificationStatus);
  }

  if (search) {
    filteredWinners = filteredWinners.filter((item) => {
      const fullName = String(item.profiles?.full_name || "").toLowerCase();
      const userId = String(item.user_id || "").toLowerCase();
      return fullName.includes(search) || userId.includes(search);
    });
  }

  const winnersWithUrls = await attachProofAccessUrls(filteredWinners);

  return res.status(200).json({ draw, prizePool: prizePool || null, winners: winnersWithUrls });
});

drawsRouter.get("/admin/months", requireAuth, requireAdmin, async (_req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data: draws, error: drawsError } = await db
    .from("draws")
    .select("id,draw_month,status,draw_mode,published_at")
    .order("draw_month", { ascending: false })
    .limit(36);

  if (drawsError) {
    return res.status(500).json({ error: drawsError.message });
  }

  const drawIds = (draws || []).map((item) => item.id);

  let winnerCountsByDraw = new Map();
  if (drawIds.length > 0) {
    const { data: winnerRows, error: winnersError } = await db
      .from("winners")
      .select("draw_id,id")
      .in("draw_id", drawIds);

    if (winnersError) {
      return res.status(500).json({ error: winnersError.message });
    }

    winnerCountsByDraw = (winnerRows || []).reduce((map, row) => {
      map.set(row.draw_id, (map.get(row.draw_id) || 0) + 1);
      return map;
    }, new Map());
  }

  const items = (draws || []).map((item) => ({
    ...item,
    winner_count: winnerCountsByDraw.get(item.id) || 0,
  }));

  const latestPublishedWithWinners = items.find((item) => item.status === "published" && Number(item.winner_count || 0) > 0) || null;
  const latestPublished = items.find((item) => item.status === "published") || null;
  const defaultMonth = latestPublishedWithWinners?.draw_month || latestPublished?.draw_month || items[0]?.draw_month || null;

  return res.status(200).json({
    items,
    defaultMonth,
  });
});

drawsRouter.get("/admin/month-validation", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const month = firstOfMonthIso(req.query.month || new Date());

  if (!month) {
    return res.status(400).json({ error: "month must be a valid date value" });
  }

  const { data: draw, error: drawError } = await db
    .from("draws")
    .select("id,draw_month,status,draw_mode,drawn_numbers,jackpot_rollover_cents,published_at")
    .eq("draw_month", month)
    .maybeSingle();

  if (drawError) {
    return res.status(500).json({ error: drawError.message });
  }

  if (!draw) {
    return res.status(200).json({
      month,
      draw: null,
      checks: {
        drawExists: false,
        published: false,
      },
      counts: {
        entries: 0,
        winners: 0,
      },
      rollover: null,
    });
  }

  const [{ data: entries, error: entriesError }, { data: winners, error: winnersError }, { data: prizePool, error: poolError }] = await Promise.all([
    db.from("draw_entries").select("id", { count: "exact", head: false }).eq("draw_id", draw.id),
    db.from("winners").select("id,match_tier", { count: "exact", head: false }).eq("draw_id", draw.id),
    db.from("prize_pools").select("*").eq("draw_id", draw.id).maybeSingle(),
  ]);

  if (entriesError || winnersError || poolError) {
    return res.status(500).json({ error: entriesError?.message || winnersError?.message || poolError?.message });
  }

  const tier5Winners = (winners || []).filter((winner) => winner.match_tier === 5).length;

  const { data: nextDraw } = await db
    .from("draws")
    .select("id,draw_month")
    .gt("draw_month", draw.draw_month)
    .order("draw_month", { ascending: true })
    .limit(1)
    .maybeSingle();

  let nextPool = null;
  if (nextDraw?.id) {
    const { data } = await db
      .from("prize_pools")
      .select("rollover_in_cents")
      .eq("draw_id", nextDraw.id)
      .maybeSingle();
    nextPool = data || null;
  }

  const rolloverOut = Number(prizePool?.rollover_out_cents || 0);
  const rolloverInNext = Number(nextPool?.rollover_in_cents || 0);
  const basePool = Number(prizePool?.subscription_pool_cents || 0);
  const expectedTier5 = Math.floor((basePool * 40) / 100);
  const expectedTier4 = Math.floor((basePool * 35) / 100);
  const expectedTier3 = Math.max(0, basePool - expectedTier5 - expectedTier4);

  return res.status(200).json({
    month,
    draw,
    counts: {
      entries: entries?.length || 0,
      winners: winners?.length || 0,
      tier5Winners,
    },
    checks: {
      drawExists: true,
      published: draw.status === "published",
      hasPrizePoolRow: Boolean(prizePool),
      distributionTotalsMatchPool: prizePool
        ? Number(prizePool.tier_5_cents || 0) + Number(prizePool.tier_4_cents || 0) + Number(prizePool.tier_3_cents || 0) === basePool
        : null,
      distributionMatchesConfiguredSplit: prizePool
        ? Number(prizePool.tier_5_cents || 0) === expectedTier5
          && Number(prizePool.tier_4_cents || 0) === expectedTier4
          && Number(prizePool.tier_3_cents || 0) === expectedTier3
        : null,
      rolloverExpectedWhenNoTier5: tier5Winners === 0 ? rolloverOut > 0 : rolloverOut === 0,
      rolloverCarriedToNextMonth: nextPool ? rolloverOut === rolloverInNext : null,
    },
    prizePool: prizePool || null,
    rollover: {
      rolloverOut,
      nextMonth: nextDraw?.draw_month || null,
      rolloverInNext: nextPool ? rolloverInNext : null,
    },
  });
});

drawsRouter.post("/simulate", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getDbClient();

    if (!db) {
      return res.status(500).json({ error: "Supabase is not configured" });
    }

    const mode = req.body?.mode || "random";
    const month = req.body?.month || null;
    if (month && !firstOfMonthFromInput(month)) {
      return res.status(400).json({ error: "month must be a valid date value" });
    }

    const result = await runDraw({
      db,
      mode,
      monthValue: month,
      createdBy: req.user.id,
      persist: false,
    });

    return res.status(200).json({ message: "Simulation completed (preview only, not saved)", ...result });
  } catch (error) {
    if (/numbers must|month must/i.test(error.message || "")) {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
});

drawsRouter.post("/publish", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getDbClient();

    if (!db) {
      return res.status(500).json({ error: "Supabase is not configured" });
    }

    const mode = req.body?.mode || "random";
    const month = req.body?.month || null;
    const numbers = Array.isArray(req.body?.numbers) ? req.body.numbers : undefined;
    if (month && !firstOfMonthFromInput(month)) {
      return res.status(400).json({ error: "month must be a valid date value" });
    }

    const result = await runDraw({
      db,
      mode,
      monthValue: month,
      createdBy: req.user.id,
      persist: true,
      numbers,
    });

    return res.status(200).json({ message: "Draw published", ...result });
  } catch (error) {
    if (/numbers must|month must/i.test(error.message || "")) {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
});

drawsRouter.post("/winners/:winnerId/proof", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const proofPath = String(req.body?.proofPath || "").trim();

  if (!proofPath) {
    return res.status(400).json({ error: "proofPath is required" });
  }

  const { data: winner, error: winnerError } = await db
    .from("winners")
    .select("id,user_id,verification_status,payout_status,proof_url")
    .eq("id", req.params.winnerId)
    .single();

  if (winnerError || !winner) {
    return res.status(404).json({ error: "Winner record not found" });
  }

  if (winner.user_id !== req.user.id) {
    return res.status(403).json({ error: "You can only upload proof for your own winning" });
  }

  if (!isValidProofPathForWinner(proofPath, req.user.id, req.params.winnerId)) {
    return res.status(400).json({ error: "proofPath is not valid for this winner" });
  }

  if (winner.payout_status === "paid") {
    return res.status(409).json({ error: "Proof cannot be updated after payout is marked paid" });
  }

  if (winner.verification_status === "approved") {
    return res.status(409).json({ error: "Proof cannot be updated after verification is approved" });
  }

  if (winner.proof_url && winner.verification_status !== "rejected") {
    return res.status(409).json({ error: "Proof already submitted and under review" });
  }

  const { data, error } = await db
    .from("winners")
    .update({
      proof_url: proofPath,
      verification_status: "pending",
      rejection_reason: null,
    })
    .eq("id", req.params.winnerId)
    .select("id,proof_url,verification_status,rejection_reason")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  const winnersWithUrls = await attachProofAccessUrls([data]);

  return res.status(200).json({ message: "Proof uploaded", winner: winnersWithUrls[0] || data });
});

drawsRouter.patch("/winners/:winnerId/review", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const status = String(req.body?.verificationStatus || "").toLowerCase();
  const rejectionReasonRaw = req.body?.rejectionReason;
  const rejectionReason = typeof rejectionReasonRaw === "string" ? rejectionReasonRaw.trim() : "";

  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({ error: "verificationStatus must be approved or rejected" });
  }

  if (status === "rejected" && !rejectionReason) {
    return res.status(400).json({ error: "rejectionReason is required when rejecting a winner" });
  }

  const { data: existingWinner, error: existingWinnerError } = await db
    .from("winners")
    .select("id,proof_url,verification_status,payout_status")
    .eq("id", req.params.winnerId)
    .maybeSingle();

  if (existingWinnerError || !existingWinner) {
    return res.status(404).json({ error: "Winner record not found" });
  }

  if (!existingWinner.proof_url) {
    return res.status(400).json({ error: "Proof must be uploaded before review" });
  }

  if (existingWinner.payout_status === "paid") {
    return res.status(409).json({ error: "Cannot review winner after payout is marked paid" });
  }

  if (existingWinner.verification_status !== "pending") {
    return res.status(409).json({ error: "Only pending winners can be reviewed" });
  }

  if (existingWinner.verification_status === status) {
    return res.status(200).json({
      message: `Winner already ${status}`,
      winner: {
        id: existingWinner.id,
        verification_status: existingWinner.verification_status,
      },
    });
  }

  const { data, error } = await db
    .from("winners")
    .update({
      verification_status: status,
      rejection_reason: status === "rejected" ? rejectionReason : null,
      reviewed_by: req.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", req.params.winnerId)
    .select("id,verification_status,rejection_reason,reviewed_by,reviewed_at")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ message: "Winner review updated", winner: data });
});

drawsRouter.patch("/winners/:winnerId/payout", requireAuth, requireAdmin, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const payoutStatus = String(req.body?.payoutStatus || "").toLowerCase();

  if (payoutStatus !== "paid") {
    return res.status(400).json({ error: "Only payoutStatus=paid is supported" });
  }

  const { data: existingWinner, error: existingWinnerError } = await db
    .from("winners")
    .select("id,verification_status,payout_status")
    .eq("id", req.params.winnerId)
    .maybeSingle();

  if (existingWinnerError || !existingWinner) {
    return res.status(404).json({ error: "Winner record not found" });
  }

  if (existingWinner.verification_status !== "approved") {
    return res.status(400).json({ error: "Winner must be approved before marking as paid" });
  }

  if (existingWinner.payout_status === "paid") {
    return res.status(200).json({
      message: "Winner already marked as paid",
      winner: {
        id: existingWinner.id,
        payout_status: "paid",
      },
    });
  }

  const { data, error } = await db
    .from("winners")
    .update({
      payout_status: "paid",
      paid_at: new Date().toISOString(),
    })
    .eq("id", req.params.winnerId)
    .select("id,payout_status,paid_at")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ message: "Payout updated", winner: data });
});

export default drawsRouter;
