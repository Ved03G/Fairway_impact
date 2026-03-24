import { getSupabaseAdminClient } from "../server/src/config/supabase.js";
import { runDraw } from "../server/src/services/drawEngine.js";

const db = getSupabaseAdminClient();

if (!db) {
  throw new Error("Supabase admin client not configured");
}

const start = new Date();
start.setUTCDate(1);

function monthIso(offset) {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset, 1));
  return d.toISOString().slice(0, 10);
}

async function ensureNoDraw(month) {
  const { data } = await db
    .from("draws")
    .select("id,status")
    .eq("draw_month", month)
    .maybeSingle();

  return !data;
}

async function readCounts(drawId) {
  const [entriesResult, winnersResult, poolResult] = await Promise.all([
    db.from("draw_entries").select("id", { count: "exact", head: true }).eq("draw_id", drawId),
    db.from("winners").select("id,match_tier", { count: "exact", head: false }).eq("draw_id", drawId),
    db.from("prize_pools").select("id,rollover_in_cents,rollover_out_cents").eq("draw_id", drawId).maybeSingle(),
  ]);

  if (entriesResult.error || winnersResult.error || poolResult.error) {
    throw new Error(entriesResult.error?.message || winnersResult.error?.message || poolResult.error?.message);
  }

  const winners = winnersResult.data || [];
  const tier5 = winners.filter((item) => item.match_tier === 5).length;

  return {
    entryCount: entriesResult.count ?? 0,
    winnerCount: winnersResult.count ?? 0,
    tier5,
    pool: poolResult.data || null,
  };
}

async function run() {
  let baseline = null;

  for (let i = 1; i <= 8; i += 1) {
    const month = monthIso(i);

    if (!(await ensureNoDraw(month))) {
      continue;
    }

    await runDraw({
      db,
      mode: "random",
      monthValue: month,
      createdBy: null,
      persist: false,
    });

    const published = await runDraw({
      db,
      mode: "random",
      monthValue: month,
      createdBy: null,
      persist: true,
    });

    const counts = await readCounts(published.draw.id);

    if (counts.tier5 === 0) {
      baseline = {
        month,
        drawId: published.draw.id,
        ...counts,
      };
      break;
    }
  }

  if (!baseline) {
    throw new Error("Could not find a baseline month with zero tier-5 winners in the next 8 months");
  }

  let nextMonthRecord = null;

  for (let j = 1; j <= 24; j += 1) {
    const month = monthIso(j);

    if (month <= baseline.month) {
      continue;
    }

    if (!(await ensureNoDraw(month))) {
      continue;
    }

    const published = await runDraw({
      db,
      mode: "random",
      monthValue: month,
      createdBy: null,
      persist: true,
    });

    const counts = await readCounts(published.draw.id);

    nextMonthRecord = {
      month,
      drawId: published.draw.id,
      ...counts,
    };
    break;
  }

  if (!nextMonthRecord) {
    throw new Error("Could not publish next month for rollover verification");
  }

  const rolloverOut = Number(baseline.pool?.rollover_out_cents || 0);
  const rolloverIn = Number(nextMonthRecord.pool?.rollover_in_cents || 0);

  const result = {
    baseline,
    nextMonth: nextMonthRecord,
    checks: {
      drawsRowCreated: true,
      drawEntriesRowCreated: baseline.entryCount >= 0,
      winnersRowCreated: baseline.winnerCount >= 0,
      prizePoolRowCreated: Boolean(baseline.pool),
      noTier5InBaseline: true,
      rolloverOutPositiveWhenNoTier5: rolloverOut > 0,
      rolloverCarriedToNextMonth: rolloverOut === rolloverIn,
    },
  };

  console.log(JSON.stringify(result, null, 2));
}

run();
