import { getSupabaseAdminClient } from "../server/src/config/supabase.js";

const db = getSupabaseAdminClient();

if (!db) {
  throw new Error("Supabase admin client is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server/.env");
}

const DEMO_USERS = [
  {
    email: "admin@example.com",
    password: "Admin@123",
    fullName: "Platform Admin",
    role: "admin",
    countryCode: "IN",
  },
  {
    email: "member.active@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Rohan Mehta",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.trial@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Ananya Singh",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.lapsed@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Vikram Rao",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.canceled@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Neha Kapoor",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.inactive@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Arjun Patel",
    role: "subscriber",
    countryCode: "IN",
  },
];

const CHARITIES = [
  {
    name: "First Tee Future Fund",
    slug: "first-tee-future-fund",
    description: "Supports junior players from underserved communities with training, equipment, and mentorship.",
    image_url: "https://images.unsplash.com/photo-1592919505780-303950717480",
    website_url: "https://example.org/first-tee-future-fund",
    location: "Mumbai, IN",
    upcoming_events: [{ title: "Spring Charity Golf Day", date: "2026-05-10" }],
    is_featured: true,
    is_active: true,
  },
  {
    name: "Greens for Good Health",
    slug: "greens-for-good-health",
    description: "Funds mobile health screenings and chronic care support programs in local communities.",
    image_url: "https://images.unsplash.com/photo-1584515933487-779824d29309",
    website_url: "https://example.org/greens-for-good-health",
    location: "Pune, IN",
    upcoming_events: [{ title: "Wellness Open Fundraiser", date: "2026-06-21" }],
    is_featured: false,
    is_active: true,
  },
  {
    name: "Waterways Restoration Trust",
    slug: "waterways-restoration-trust",
    description: "Restores wetlands and river ecosystems using volunteer-led conservation projects.",
    image_url: "https://images.unsplash.com/photo-1527489377706-5bf97e608852",
    website_url: "https://example.org/waterways-restoration-trust",
    location: "Bengaluru, IN",
    upcoming_events: [{ title: "Riverbank Cleanup Classic", date: "2026-07-03" }],
    is_featured: false,
    is_active: true,
  },
  {
    name: "Hope Caddie Foundation",
    slug: "hope-caddie-foundation",
    description: "Provides scholarships and emergency grants for golf support workers and families.",
    image_url: "https://images.unsplash.com/photo-1521412644187-c49fa049e84d",
    website_url: "https://example.org/hope-caddie-foundation",
    location: "Delhi, IN",
    upcoming_events: [{ title: "Evening Gala and Pro-Am", date: "2026-08-14" }],
    is_featured: false,
    is_active: true,
  },
  {
    name: "Drive to Learn Initiative",
    slug: "drive-to-learn-initiative",
    description: "Builds after-school STEM programs tied to sports analytics and youth leadership.",
    image_url: "https://images.unsplash.com/photo-1509062522246-3755977927d7",
    website_url: "https://example.org/drive-to-learn-initiative",
    location: "Hyderabad, IN",
    upcoming_events: [{ title: "Junior STEM Scramble", date: "2026-09-18" }],
    is_featured: false,
    is_active: true,
  },
  {
    name: "Women in Golf Futures",
    slug: "women-in-golf-futures",
    description: "Supports scholarships and coaching pathways for girls and women in golf.",
    image_url: "https://images.unsplash.com/photo-1469571486292-b53601020f1f",
    website_url: "https://example.org/women-in-golf-futures",
    location: "Chennai, IN",
    upcoming_events: [{ title: "Women Leaders Invitational", date: "2026-10-05" }],
    is_featured: false,
    is_active: true,
  },
];

function monthStart(offsetFromCurrentMonth) {
  const now = new Date();
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetFromCurrentMonth, 1));
  return date.toISOString().slice(0, 10);
}

function isoDaysFromNow(dayOffset) {
  const now = new Date();
  const date = new Date(now.getTime() + (dayOffset * 24 * 60 * 60 * 1000));
  return date.toISOString();
}

function isoDateDaysAgo(dayOffset) {
  const now = new Date();
  const date = new Date(now.getTime() - (dayOffset * 24 * 60 * 60 * 1000));
  return date.toISOString().slice(0, 10);
}

async function findAuthUserByEmail(email) {
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(error.message);
    }

    const users = data?.users || [];
    const found = users.find((item) => String(item.email || "").toLowerCase() === email.toLowerCase());
    if (found) {
      return found;
    }

    if (users.length < perPage) {
      return null;
    }

    page += 1;
  }
}

async function ensureAuthUser(user) {
  const existing = await findAuthUserByEmail(user.email);

  if (existing?.id) {
    const { error: updateError } = await db.auth.admin.updateUserById(existing.id, {
      password: user.password,
      email_confirm: true,
      user_metadata: {
        full_name: user.fullName,
      },
    });

    if (updateError) {
      throw new Error(updateError.message);
    }

    return existing.id;
  }

  const { data, error } = await db.auth.admin.createUser({
    email: user.email,
    password: user.password,
    email_confirm: true,
    user_metadata: {
      full_name: user.fullName,
    },
  });

  if (error || !data?.user?.id) {
    throw new Error(error?.message || `Failed to create user: ${user.email}`);
  }

  return data.user.id;
}

async function upsertProfiles(usersWithIds) {
  const payload = usersWithIds.map((item) => ({
    id: item.id,
    role: item.role,
    full_name: item.fullName,
    country_code: item.countryCode,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await db.from("profiles").upsert(payload, { onConflict: "id" });
  if (error) {
    throw new Error(error.message);
  }
}

async function upsertCharities() {
  const { error } = await db.from("charities").upsert(CHARITIES, { onConflict: "slug" });
  if (error) {
    throw new Error(error.message);
  }

  const { data, error: readError } = await db
    .from("charities")
    .select("id,slug")
    .in("slug", CHARITIES.map((item) => item.slug));

  if (readError) {
    throw new Error(readError.message);
  }

  const map = new Map();
  (data || []).forEach((item) => map.set(item.slug, item.id));
  return map;
}

async function hasSubscriptionSourceColumn() {
  const { error } = await db
    .from("subscriptions")
    .select("source")
    .limit(1);

  if (!error) {
    return true;
  }

  return false;
}

async function seedSubscriptions(usersWithIds, hasSourceColumn) {
  const userIds = usersWithIds.map((item) => item.id);

  let deleteQuery = db
    .from("subscriptions")
    .delete()
    .in("user_id", userIds);

  if (hasSourceColumn) {
    deleteQuery = deleteQuery.eq("source", "seed");
  }

  const { error: deleteError } = await deleteQuery;

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  const now = new Date();
  const in30Days = new Date(now.getTime() + (30 * 24 * 60 * 60 * 1000)).toISOString();
  const in365Days = new Date(now.getTime() + (365 * 24 * 60 * 60 * 1000)).toISOString();
  const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000)).toISOString();

  const byEmail = new Map(usersWithIds.map((item) => [item.email, item.id]));

  const records = [
    {
      user_id: byEmail.get("member.active@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "active",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: now.toISOString(),
      current_period_end: in30Days,
      cancel_at_period_end: false,
    },
    {
      user_id: byEmail.get("member.trial@fairwayimpact.dev"),
      plan_type: "yearly",
      status: "trialing",
      amount_cents: 1200000,
      currency: "inr",
      current_period_start: now.toISOString(),
      current_period_end: in365Days,
      cancel_at_period_end: false,
    },
    {
      user_id: byEmail.get("member.lapsed@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "lapsed",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: sevenDaysAgo,
      current_period_end: sevenDaysAgo,
      cancel_at_period_end: true,
      canceled_at: sevenDaysAgo,
    },
    {
      user_id: byEmail.get("member.canceled@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "canceled",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: sevenDaysAgo,
      current_period_end: in30Days,
      cancel_at_period_end: true,
      canceled_at: sevenDaysAgo,
    },
    {
      user_id: byEmail.get("member.inactive@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "inactive",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: null,
      current_period_end: null,
      cancel_at_period_end: false,
    },
  ];

  const payload = hasSourceColumn
    ? records.map((row) => ({ ...row, source: "seed" }))
    : records;

  const { error } = await db.from("subscriptions").insert(payload);
  if (error) {
    throw new Error(error.message);
  }
}

async function seedPreferences(usersWithIds, charityMap) {
  const activeCharityIds = Array.from(charityMap.values());
  const payload = usersWithIds
    .filter((item) => item.role === "subscriber")
    .map((item, idx) => ({
      user_id: item.id,
      charity_id: activeCharityIds[idx % activeCharityIds.length],
      contribution_percent: 10 + (idx * 5),
      pending_contribution_percent: null,
      updated_at: new Date().toISOString(),
    }));

  const { error } = await db.from("user_charity_preferences").upsert(payload, { onConflict: "user_id" });
  if (error) {
    throw new Error(error.message);
  }
}

async function seedScores(usersWithIds) {
  const subscriberIds = usersWithIds.filter((item) => item.role === "subscriber").map((item) => item.id);

  const { error: deleteError } = await db.from("scores").delete().in("user_id", subscriberIds);
  if (deleteError) {
    throw new Error(deleteError.message);
  }

  const scoreRows = [];
  subscriberIds.forEach((userId, userIdx) => {
    for (let i = 0; i < 4; i += 1) {
      scoreRows.push({
        user_id: userId,
        score: 24 + ((userIdx + i) % 11),
        played_at: isoDateDaysAgo((i + 1) * 6 + (userIdx * 2)),
      });
    }
  });

  const { error } = await db.from("scores").insert(scoreRows);
  if (error) {
    throw new Error(error.message);
  }
}

async function seedDraws(usersWithIds) {
  const adminUser = usersWithIds.find((item) => item.role === "admin");
  const publishedAtTwoMonthsAgo = isoDaysFromNow(-69);
  const publishedAtLastMonth = isoDaysFromNow(-39);
  const drawRows = [
    {
      draw_month: monthStart(-2),
      draw_mode: "weighted",
      status: "published",
      drawn_numbers: [4, 11, 19, 32, 41],
      simulated_at: isoDaysFromNow(-70),
      published_at: publishedAtTwoMonthsAgo,
      jackpot_rollover_cents: 0,
      created_by: adminUser?.id || null,
      updated_at: new Date().toISOString(),
    },
    {
      draw_month: monthStart(-1),
      draw_mode: "random",
      status: "published",
      drawn_numbers: [7, 13, 21, 33, 42],
      simulated_at: isoDaysFromNow(-40),
      published_at: publishedAtLastMonth,
      jackpot_rollover_cents: 150000,
      created_by: adminUser?.id || null,
      updated_at: new Date().toISOString(),
    },
    {
      draw_month: monthStart(0),
      draw_mode: "weighted",
      status: "draft",
      drawn_numbers: [5, 12, 20, 29, 44],
      simulated_at: null,
      published_at: null,
      jackpot_rollover_cents: 0,
      created_by: adminUser?.id || null,
      updated_at: new Date().toISOString(),
    },
  ];

  const { error: upsertError } = await db.from("draws").upsert(drawRows, { onConflict: "draw_month" });
  if (upsertError) {
    throw new Error(upsertError.message);
  }

  const { data: draws, error: readError } = await db
    .from("draws")
    .select("id,draw_month")
    .in("draw_month", drawRows.map((item) => item.draw_month));

  if (readError) {
    throw new Error(readError.message);
  }

  const drawByMonth = new Map((draws || []).map((item) => [item.draw_month, item.id]));
  const publishedDrawIds = [drawByMonth.get(monthStart(-2)), drawByMonth.get(monthStart(-1))].filter(Boolean);

  if (publishedDrawIds.length === 0) {
    return;
  }

  await db.from("winners").delete().in("draw_id", publishedDrawIds);
  await db.from("draw_entries").delete().in("draw_id", publishedDrawIds);
  await db.from("prize_pools").delete().in("draw_id", publishedDrawIds);

  const subscribers = usersWithIds.filter((item) => item.role === "subscriber");

  const entryRows = [];
  publishedDrawIds.forEach((drawId, drawIdx) => {
    subscribers.forEach((user, userIdx) => {
      const base = 3 + drawIdx + userIdx;
      entryRows.push({
        draw_id: drawId,
        user_id: user.id,
        player_numbers: [
          ((base + 2) % 45) + 1,
          ((base + 7) % 45) + 1,
          ((base + 13) % 45) + 1,
          ((base + 21) % 45) + 1,
          ((base + 31) % 45) + 1,
        ],
        matched_count: Math.min(5, Math.max(0, (userIdx + drawIdx) % 5)),
        eligible: true,
      });
    });
  });

  const { error: entryError } = await db.from("draw_entries").insert(entryRows);
  if (entryError) {
    throw new Error(entryError.message);
  }

  const drawTwoMonthsAgo = drawByMonth.get(monthStart(-2));
  const drawLastMonth = drawByMonth.get(monthStart(-1));

  const byEmail = new Map(usersWithIds.map((item) => [item.email, item.id]));
  const activeMemberId = byEmail.get("member.active@fairwayimpact.dev");
  const trialMemberId = byEmail.get("member.trial@fairwayimpact.dev");
  const canceledMemberId = byEmail.get("member.canceled@fairwayimpact.dev");
  const lapsedMemberId = byEmail.get("member.lapsed@fairwayimpact.dev");

  await db.from("draw_entries").update({ matched_count: 4 }).eq("draw_id", drawTwoMonthsAgo).eq("user_id", activeMemberId);
  await db.from("draw_entries").update({ matched_count: 3 }).eq("draw_id", drawTwoMonthsAgo).eq("user_id", trialMemberId);
  await db.from("draw_entries").update({ matched_count: 5 }).eq("draw_id", drawLastMonth).eq("user_id", activeMemberId);
  await db.from("draw_entries").update({ matched_count: 4 }).eq("draw_id", drawLastMonth).eq("user_id", canceledMemberId);
  await db.from("draw_entries").update({ matched_count: 3 }).eq("draw_id", drawLastMonth).eq("user_id", lapsedMemberId);

  const winnersRows = [
    {
      draw_id: drawTwoMonthsAgo,
      user_id: activeMemberId,
      match_tier: 4,
      prize_cents: 84000,
      payout_status: "paid",
      verification_status: "approved",
      reviewed_by: adminUser?.id || null,
      reviewed_at: isoDaysFromNow(-67),
      paid_at: isoDaysFromNow(-66),
      created_at: publishedAtTwoMonthsAgo,
    },
    {
      draw_id: drawTwoMonthsAgo,
      user_id: trialMemberId,
      match_tier: 3,
      prize_cents: 60000,
      payout_status: "paid",
      verification_status: "approved",
      reviewed_by: adminUser?.id || null,
      reviewed_at: isoDaysFromNow(-67),
      paid_at: isoDaysFromNow(-66),
      created_at: publishedAtTwoMonthsAgo,
    },
    {
      draw_id: drawLastMonth,
      user_id: activeMemberId,
      match_tier: 5,
      prize_cents: 270000,
      payout_status: "paid",
      verification_status: "approved",
      reviewed_by: adminUser?.id || null,
      reviewed_at: isoDaysFromNow(-35),
      paid_at: isoDaysFromNow(-34),
      created_at: publishedAtLastMonth,
    },
    {
      draw_id: drawLastMonth,
      user_id: canceledMemberId,
      match_tier: 4,
      prize_cents: 105000,
      payout_status: "pending",
      verification_status: "pending",
      created_at: publishedAtLastMonth,
    },
    {
      draw_id: drawLastMonth,
      user_id: lapsedMemberId,
      match_tier: 3,
      prize_cents: 75000,
      payout_status: "pending",
      verification_status: "approved",
      reviewed_by: adminUser?.id || null,
      reviewed_at: isoDaysFromNow(-35),
      created_at: publishedAtLastMonth,
    },
  ].filter((row) => row.draw_id && row.user_id);

  const { error: winnersError } = await db.from("winners").insert(winnersRows);
  if (winnersError) {
    throw new Error(winnersError.message);
  }

  const prizePools = [
    {
      draw_id: drawTwoMonthsAgo,
      active_subscriber_count: 4,
      subscription_pool_cents: 240000,
      rollover_in_cents: 0,
      tier_5_cents: 96000,
      tier_4_cents: 84000,
      tier_3_cents: 60000,
      rollover_out_cents: 150000,
    },
    {
      draw_id: drawLastMonth,
      active_subscriber_count: 4,
      subscription_pool_cents: 300000,
      rollover_in_cents: 150000,
      tier_5_cents: 120000,
      tier_4_cents: 105000,
      tier_3_cents: 75000,
      rollover_out_cents: 0,
    },
  ].filter((row) => row.draw_id);

  const { error: poolError } = await db.from("prize_pools").insert(prizePools);
  if (poolError) {
    throw new Error(poolError.message);
  }
}

async function seedDonations(usersWithIds, charityMap) {
  const charityIds = Array.from(charityMap.values());
  const subscriberIds = usersWithIds.filter((item) => item.role === "subscriber").map((item) => item.id);

  const existing = await db
    .from("independent_donations")
    .select("id,note")
    .like("note", "Demo seed donation:%");

  if (existing.data?.length) {
    await db.from("independent_donations").delete().in("id", existing.data.map((item) => item.id));
  }

  const rows = subscriberIds.slice(0, 5).map((userId, idx) => ({
    user_id: userId,
    charity_id: charityIds[idx % charityIds.length],
    amount_cents: 15000 + (idx * 5000),
    currency: "inr",
    note: `Demo seed donation:${idx + 1}`,
    donated_at: isoDaysFromNow(-((idx + 1) * 9)),
  }));

  const { error } = await db.from("independent_donations").insert(rows);
  if (error) {
    throw new Error(error.message);
  }
}

async function run() {
  const hasSourceColumn = await hasSubscriptionSourceColumn();

  const usersWithIds = [];
  for (const user of DEMO_USERS) {
    const id = await ensureAuthUser(user);
    usersWithIds.push({ ...user, id });
  }

  await upsertProfiles(usersWithIds);

  const charityMap = await upsertCharities();
  await seedPreferences(usersWithIds, charityMap);
  await seedSubscriptions(usersWithIds, hasSourceColumn);
  await seedScores(usersWithIds);
  await seedDraws(usersWithIds);
  await seedDonations(usersWithIds, charityMap);

  console.log("Demo dataset seeded successfully.");
  if (!hasSourceColumn) {
    console.log("Note: subscriptions.source column is missing. Run supabase/sql/subscription_source_patch.sql to enable full demo-vs-stripe billing mode.");
  }
  console.log("Credentials:");
  DEMO_USERS.forEach((user) => {
    console.log(`- ${user.email} | ${user.password} | ${user.role}`);
  });
}

run().catch((error) => {
  console.error("Demo seed failed:", error.message);
  process.exit(1);
});
