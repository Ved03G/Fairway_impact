import { Router } from "express";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { requireActiveSubscription } from "../middleware/requireActiveSubscription.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { ensureProfileForUser } from "../services/userProfileSync.js";
import { validateScorePayload } from "../utils/scoreValidation.js";

const scoresRouter = Router();
const SCORE_LIMIT = 5;

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

function toScoreResponseRow(row) {
  return {
    id: row.id,
    score: row.score,
    playedAt: row.played_at,
    createdAt: row.created_at,
  };
}

async function fetchUserScores(db, userId, { ascending = false } = {}) {
  const { data, error } = await db
    .from("scores")
    .select("id,score,played_at,created_at")
    .eq("user_id", userId)
    .order("played_at", { ascending })
    .order("created_at", { ascending });

  if (error) {
    return { items: [], error: error.message };
  }

  return { items: data || [], error: null };
}

async function trimUserScoresToLimit(db, userId, limit) {
  const { items, error } = await fetchUserScores(db, userId, { ascending: true });
  if (error) {
    return { ok: false, error };
  }

  const overflow = Math.max(0, items.length - limit);
  if (overflow === 0) {
    return { ok: true };
  }

  const idsToDelete = items.slice(0, overflow).map((item) => item.id);
  if (idsToDelete.length === 0) {
    return { ok: true };
  }

  const { error: deleteError } = await db
    .from("scores")
    .delete()
    .eq("user_id", userId)
    .in("id", idsToDelete);

  if (deleteError) {
    return { ok: false, error: deleteError.message };
  }

  return { ok: true };
}

async function listLatestUserScores(db, userId) {
  const trimResult = await trimUserScoresToLimit(db, userId, SCORE_LIMIT);
  if (!trimResult.ok) {
    return { items: [], error: trimResult.error };
  }

  const { data, error } = await db
    .from("scores")
    .select("id,score,played_at,created_at")
    .eq("user_id", userId)
    .order("played_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(SCORE_LIMIT);

  if (error) {
    return { items: [], error: error.message };
  }

  return { items: (data || []).map(toScoreResponseRow), error: null };
}

scoresRouter.get("/", requireAuth, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { items, error } = await listLatestUserScores(db, req.user.id);

  if (error) {
    return res.status(500).json({ error });
  }

  res.status(200).json({
    count: items.length,
    items,
  });
});

scoresRouter.post("/", requireAuth, requireActiveSubscription, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const validation = validateScorePayload(req.body);

  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const profileResult = await ensureProfileForUser(req.user);

  if (!profileResult.ok) {
    return res.status(500).json({ error: `Unable to ensure user profile: ${profileResult.reason}` });
  }

  const playedAt = String(validation.value.playedAt).slice(0, 10);

  const { items: existing, error: existingError } = await fetchUserScores(db, req.user.id, { ascending: true });
  if (existingError) {
    return res.status(500).json({ error: existingError });
  }

  const roomLimit = SCORE_LIMIT - 1;
  if (existing.length > roomLimit) {
    const overflow = existing.length - roomLimit;
    const idsToDelete = existing.slice(0, overflow).map((item) => item.id);
    if (idsToDelete.length > 0) {
      const { error: deleteError } = await db
        .from("scores")
        .delete()
        .eq("user_id", req.user.id)
        .in("id", idsToDelete);

      if (deleteError) {
        return res.status(500).json({ error: deleteError.message });
      }
    }
  }

  const { error: insertError } = await db.from("scores").insert({
    user_id: req.user.id,
    score: validation.value.score,
    played_at: playedAt,
  });

  if (insertError) {
    return res.status(500).json({ error: insertError.message });
  }

  const { items, error: listError } = await listLatestUserScores(db, req.user.id);

  if (listError) {
    return res.status(500).json({ error: listError });
  }

  return res.status(201).json({
    message: "Score saved",
    count: items.length,
    items,
  });
});

scoresRouter.patch("/:scoreId", requireAuth, requireActiveSubscription, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const validation = validateScorePayload(req.body);

  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const playedAt = String(validation.value.playedAt).slice(0, 10);

  const { data: updatedScore, error: updateError } = await db
    .from("scores")
    .update({
      score: validation.value.score,
      played_at: playedAt,
    })
    .eq("id", req.params.scoreId)
    .eq("user_id", req.user.id)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return res.status(500).json({ error: updateError.message });
  }

  if (!updatedScore?.id) {
    return res.status(404).json({ error: "Score not found" });
  }

  const { items, error: listError } = await listLatestUserScores(db, req.user.id);

  if (listError) {
    return res.status(500).json({ error: listError });
  }

  return res.status(200).json({
    message: "Score updated",
    count: items.length,
    items,
  });
});

scoresRouter.delete("/:scoreId", requireAuth, requireActiveSubscription, async (req, res) => {
  const db = getDbClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const { data: deletedScore, error: deleteError } = await db
    .from("scores")
    .delete()
    .eq("id", req.params.scoreId)
    .eq("user_id", req.user.id)
    .select("id")
    .maybeSingle();

  if (deleteError) {
    return res.status(500).json({ error: deleteError.message });
  }

  if (!deletedScore?.id) {
    return res.status(404).json({ error: "Score not found" });
  }

  const { items, error: listError } = await listLatestUserScores(db, req.user.id);

  if (listError) {
    return res.status(500).json({ error: listError });
  }

  return res.status(200).json({
    message: "Score deleted",
    count: items.length,
    items,
  });
});

export default scoresRouter;
