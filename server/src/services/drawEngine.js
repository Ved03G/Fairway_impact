import { randomInt } from "node:crypto";
import { env } from "../config/env.js";
import { evaluateSubscriptionAccess } from "./subscriptionAccess.js";

const MIN_SCORE = 1;
const MAX_SCORE = 45;

function monthStart(dateInput = new Date()) {
  const date = new Date(dateInput);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function monthKey(value) {
  const d = monthStart(value);
  return d.toISOString().slice(0, 10);
}

function uniqueRandomNumbers(count = 5) {
  const set = new Set();

  while (set.size < count) {
    set.add(randomInt(MIN_SCORE, MAX_SCORE + 1));
  }

  return [...set].sort((a, b) => a - b);
}

function normalizeAndValidateNumbers(input) {
  if (!Array.isArray(input)) {
    throw new Error("numbers must be an array of 5 unique integers between 1 and 45");
  }

  if (input.length !== 5) {
    throw new Error("numbers must contain exactly 5 values");
  }

  const normalized = input.map((value) => Number(value));
  const unique = new Set(normalized);

  if (unique.size !== 5) {
    throw new Error("numbers must contain 5 unique values");
  }

  const invalid = normalized.some((value) => !Number.isInteger(value) || value < MIN_SCORE || value > MAX_SCORE);
  if (invalid) {
    throw new Error("numbers values must be integers between 1 and 45");
  }

  return [...normalized].sort((a, b) => a - b);
}

function weightedPick(pool, weightGetter) {
  const totalWeight = pool.reduce((sum, item) => sum + Math.max(1, weightGetter(item)), 0);
  let threshold = randomInt(1, totalWeight + 1);

  for (const item of pool) {
    threshold -= Math.max(1, weightGetter(item));
    if (threshold <= 0) {
      return item;
    }
  }

  return pool[pool.length - 1];
}

function generateWeightedNumbers(freqMap) {
  const entries = [...freqMap.entries()].map(([score, count]) => ({ score: Number(score), count }));

  if (entries.length < 5) {
    return uniqueRandomNumbers(5);
  }

  const byMost = [...entries].sort((a, b) => b.count - a.count);
  const byLeast = [...entries].sort((a, b) => a.count - b.count);

  const topPool = byMost.slice(0, Math.min(20, byMost.length));
  const bottomPool = byLeast.slice(0, Math.min(20, byLeast.length));

  const picked = new Set();

  while (picked.size < 3 && topPool.length) {
    picked.add(weightedPick(topPool, (item) => item.count).score);
  }

  while (picked.size < 5 && bottomPool.length) {
    picked.add(weightedPick(bottomPool, (item) => Math.max(1, 100 - item.count)).score);
  }

  while (picked.size < 5) {
    picked.add(uniqueRandomNumbers(1)[0]);
  }

  return [...picked].sort((a, b) => a - b);
}

function normalizePlayerNumbers(scores, userId) {
  const picked = [];
  const used = new Set();

  scores.forEach((item, idx) => {
    let candidate = Number(item.score);
    let safety = 0;

    while (used.has(candidate) && safety < 60) {
      candidate = ((candidate + idx + 6 - MIN_SCORE) % MAX_SCORE) + MIN_SCORE;
      safety += 1;
    }

    used.add(candidate);
    picked.push(candidate);
  });

  let seed = 0;
  for (const char of userId) {
    seed = (seed + char.charCodeAt(0)) % 997;
  }

  while (picked.length < 5) {
    let candidate = ((seed + picked.length * 11) % MAX_SCORE) + MIN_SCORE;
    while (used.has(candidate)) {
      candidate = (candidate % MAX_SCORE) + MIN_SCORE;
    }
    used.add(candidate);
    picked.push(candidate);
  }

  return picked.slice(0, 5).sort((a, b) => a - b);
}

function countMatches(playerNumbers, drawNumbers) {
  const drawSet = new Set(drawNumbers);
  return playerNumbers.reduce((sum, number) => sum + (drawSet.has(number) ? 1 : 0), 0);
}

function toCents(amount) {
  return Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
}

function computePrizeBuckets({ basePoolCents, rolloverInCents, winnersByTier }) {
  const tier5Base = Math.floor((basePoolCents * 40) / 100);
  const tier4 = Math.floor((basePoolCents * 35) / 100);
  const tier3 = Math.max(0, basePoolCents - tier5Base - tier4);

  const tier5Available = tier5Base + rolloverInCents;

  const tier5Count = winnersByTier[5].length;
  const tier4Count = winnersByTier[4].length;
  const tier3Count = winnersByTier[3].length;

  const tier5Each = tier5Count > 0 ? Math.floor(tier5Available / tier5Count) : 0;
  const tier4Each = tier4Count > 0 ? Math.floor(tier4 / tier4Count) : 0;
  const tier3Each = tier3Count > 0 ? Math.floor(tier3 / tier3Count) : 0;

  const rolloverOut = tier5Count > 0 ? 0 : tier5Available;

  return {
    tier5Base,
    tier4,
    tier3,
    tier5Available,
    tier5Each,
    tier4Each,
    tier3Each,
    rolloverOut,
  };
}

async function fetchActiveSubscriberBase(db) {
  const { data, error } = await db
    .from("subscriptions")
    .select("user_id,amount_cents,status,current_period_end,cancel_at_period_end,updated_at")
    .in("status", ["active", "trialing"])
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const latestByUser = new Map();
  for (const row of data || []) {
    if (!latestByUser.has(row.user_id)) {
      latestByUser.set(row.user_id, row);
    }
  }

  return [...latestByUser.values()].filter((sub) => evaluateSubscriptionAccess(sub).isActive);
}

async function fetchLatestScoresForUser(db, userId) {
  const { data, error } = await db
    .from("scores")
    .select("score,played_at,created_at")
    .eq("user_id", userId)
    .order("played_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    throw new Error(error.message);
  }

  return data || [];
}

async function buildDrawContext(db, drawNumbers) {
  const subscribers = await fetchActiveSubscriberBase(db);

  const entries = [];
  const freqMap = new Map();

  for (const sub of subscribers) {
    const scores = await fetchLatestScoresForUser(db, sub.user_id);

    if (scores.length === 0) {
      continue;
    }

    scores.forEach((s) => {
      const current = freqMap.get(s.score) || 0;
      freqMap.set(s.score, current + 1);
    });

    const playerNumbers = normalizePlayerNumbers(scores, sub.user_id);
    const matched = countMatches(playerNumbers, drawNumbers);

    entries.push({
      user_id: sub.user_id,
      player_numbers: playerNumbers,
      matched_count: matched,
      eligible: scores.length > 0,
      amount_cents: sub.amount_cents,
    });
  }

  return { entries, freqMap, subscribers };
}

export async function runDraw({ db, mode, monthValue, createdBy, persist, numbers: inputNumbers }) {
  const normalizedMode = mode === "weighted" ? "weighted" : "random";
  const drawMonth = monthKey(monthValue || new Date());

  const { data: existingDraw, error: existingError } = await db
    .from("draws")
    .select("*")
    .eq("draw_month", drawMonth)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existingDraw?.status === "published") {
    throw new Error("This month is already published and cannot be modified.");
  }

  let numbers;

  if (Array.isArray(inputNumbers) && inputNumbers.length > 0) {
    numbers = normalizeAndValidateNumbers(inputNumbers);
  } else if (normalizedMode === "weighted") {
    const { entries, freqMap } = await buildDrawContext(db, uniqueRandomNumbers(5));
    numbers = entries.length > 0 ? generateWeightedNumbers(freqMap) : uniqueRandomNumbers(5);
  } else {
    numbers = uniqueRandomNumbers(5);
  }

  const context = await buildDrawContext(db, numbers);

  const winnersByTier = {
    5: context.entries.filter((e) => e.eligible && e.matched_count === 5),
    4: context.entries.filter((e) => e.eligible && e.matched_count === 4),
    3: context.entries.filter((e) => e.eligible && e.matched_count === 3),
  };

  const activeSubscriberCount = context.subscribers.length;
  const totalSubscriptionCents = toCents(context.subscribers.reduce((sum, sub) => sum + Number(sub.amount_cents || 0), 0));

  const contributionPercent = Number.isFinite(env.prizePoolPercent) ? env.prizePoolPercent : 20;
  const basePoolCents = toCents((totalSubscriptionCents * contributionPercent) / 100);

  const currentMonthStart = monthStart(drawMonth).toISOString().slice(0, 10);

  const { data: previousDraw } = await db
    .from("draws")
    .select("id,draw_month")
    .lt("draw_month", currentMonthStart)
    .order("draw_month", { ascending: false })
    .limit(1)
    .maybeSingle();

  let rolloverInCents = 0;

  if (previousDraw?.id) {
    const { data: previousPoolData } = await db
      .from("prize_pools")
      .select("rollover_out_cents")
      .eq("draw_id", previousDraw.id)
      .maybeSingle();

    rolloverInCents = toCents(previousPoolData?.rollover_out_cents || 0);
  }
  const buckets = computePrizeBuckets({ basePoolCents, rolloverInCents, winnersByTier });

  const drawPayload = {
    draw_month: drawMonth,
    draw_mode: normalizedMode,
    status: persist ? "published" : "simulated",
    drawn_numbers: numbers,
    simulated_at: new Date().toISOString(),
    published_at: persist ? new Date().toISOString() : null,
    jackpot_rollover_cents: buckets.rolloverOut,
    created_by: createdBy || existingDraw?.created_by || null,
    updated_at: new Date().toISOString(),
  };

  if (!persist) {
    return {
      draw: {
        id: null,
        ...drawPayload,
      },
      summary: {
        mode: normalizedMode,
        numbers,
        activeSubscriberCount,
        contributionPercent,
        totalSubscriptionCents,
        basePoolCents,
        rolloverInCents,
        rolloverOutCents: buckets.rolloverOut,
        tiers: {
          match5PoolCents: buckets.tier5Base,
          match4PoolCents: buckets.tier4,
          match3PoolCents: buckets.tier3,
          match5JackpotAvailableCents: buckets.tier5Available,
        },
        winners: {
          match5: winnersByTier[5].length,
          match4: winnersByTier[4].length,
          match3: winnersByTier[3].length,
        },
        split: {
          match5Each: buckets.tier5Each,
          match4Each: buckets.tier4Each,
          match3Each: buckets.tier3Each,
        },
      },
      preview: {
        totalEntries: context.entries.length,
        sampledEntries: context.entries
          .filter((entry) => entry.matched_count >= 3)
          .slice(0, 25)
          .map((entry) => ({
            user_id: entry.user_id,
            matched_count: entry.matched_count,
            player_numbers: entry.player_numbers,
          })),
      },
    };
  }

  const { data: drawRow, error: drawUpsertError } = await db
    .from("draws")
    .upsert(drawPayload, { onConflict: "draw_month" })
    .select("*")
    .single();

  if (drawUpsertError) {
    throw new Error(drawUpsertError.message);
  }

  if (persist) {
    await db.from("draw_entries").delete().eq("draw_id", drawRow.id);
    await db.from("winners").delete().eq("draw_id", drawRow.id);

    const entriesPayload = context.entries.map((entry) => ({
      draw_id: drawRow.id,
      user_id: entry.user_id,
      player_numbers: entry.player_numbers,
      matched_count: entry.matched_count,
      eligible: entry.eligible,
    }));

    if (entriesPayload.length) {
      const { error: entriesError } = await db.from("draw_entries").insert(entriesPayload);
      if (entriesError) {
        throw new Error(entriesError.message);
      }
    }

    const winnersPayload = [];

    winnersByTier[5].forEach((w) => {
      winnersPayload.push({ draw_id: drawRow.id, user_id: w.user_id, match_tier: 5, prize_cents: buckets.tier5Each });
    });
    winnersByTier[4].forEach((w) => {
      winnersPayload.push({ draw_id: drawRow.id, user_id: w.user_id, match_tier: 4, prize_cents: buckets.tier4Each });
    });
    winnersByTier[3].forEach((w) => {
      winnersPayload.push({ draw_id: drawRow.id, user_id: w.user_id, match_tier: 3, prize_cents: buckets.tier3Each });
    });

    if (winnersPayload.length) {
      const { error: winnersInsertError } = await db.from("winners").insert(winnersPayload);
      if (winnersInsertError) {
        throw new Error(winnersInsertError.message);
      }
    }

    const prizePoolPayload = {
      draw_id: drawRow.id,
      active_subscriber_count: activeSubscriberCount,
      subscription_pool_cents: basePoolCents,
      rollover_in_cents: rolloverInCents,
      tier_5_cents: buckets.tier5Base,
      tier_4_cents: buckets.tier4,
      tier_3_cents: buckets.tier3,
      rollover_out_cents: buckets.rolloverOut,
    };

    const { error: prizePoolError } = await db
      .from("prize_pools")
      .upsert(prizePoolPayload, { onConflict: "draw_id" });

    if (prizePoolError) {
      throw new Error(prizePoolError.message);
    }
  }

  return {
    draw: drawRow,
    summary: {
      mode: normalizedMode,
      numbers,
      activeSubscriberCount,
      contributionPercent,
      totalSubscriptionCents,
      basePoolCents,
      rolloverInCents,
      rolloverOutCents: buckets.rolloverOut,
      tiers: {
        match5PoolCents: buckets.tier5Base,
        match4PoolCents: buckets.tier4,
        match3PoolCents: buckets.tier3,
        match5JackpotAvailableCents: buckets.tier5Available,
      },
      winners: {
        match5: winnersByTier[5].length,
        match4: winnersByTier[4].length,
        match3: winnersByTier[3].length,
      },
      split: {
        match5Each: buckets.tier5Each,
        match4Each: buckets.tier4Each,
        match3Each: buckets.tier3Each,
      },
    },
  };
}
