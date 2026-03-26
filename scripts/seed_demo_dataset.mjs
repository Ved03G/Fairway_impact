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
  {
    email: "member.pro@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Priya Nair",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.weekend@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Karan Malhotra",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.new@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Sara Iyer",
    role: "subscriber",
    countryCode: "IN",
  },
  {
    email: "member.pastdue@fairwayimpact.dev",
    password: "Member#2026!",
    fullName: "Dev Khanna",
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
    {
      user_id: byEmail.get("member.pro@fairwayimpact.dev"),
      plan_type: "yearly",
      status: "active",
      amount_cents: 1200000,
      currency: "inr",
      current_period_start: now.toISOString(),
      current_period_end: in365Days,
      cancel_at_period_end: false,
    },
    {
      user_id: byEmail.get("member.weekend@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "active",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: now.toISOString(),
      current_period_end: in30Days,
      cancel_at_period_end: false,
    },
    {
      user_id: byEmail.get("member.new@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "trialing",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: now.toISOString(),
      current_period_end: in30Days,
      cancel_at_period_end: false,
    },
    {
      user_id: byEmail.get("member.pastdue@fairwayimpact.dev"),
      plan_type: "monthly",
      status: "past_due",
      amount_cents: 150000,
      currency: "inr",
      current_period_start: sevenDaysAgo,
      current_period_end: in30Days,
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
  const drawBlueprint = [
    { offset: -6, mode: "weighted", numbers: [4, 11, 19, 32, 41], publishedDaysAgo: 192, basePoolCents: 220000 },
    { offset: -5, mode: "random", numbers: [6, 12, 18, 29, 43], publishedDaysAgo: 161, basePoolCents: 250000 },
    { offset: -4, mode: "weighted", numbers: [7, 13, 21, 33, 42], publishedDaysAgo: 131, basePoolCents: 280000 },
    { offset: -3, mode: "random", numbers: [3, 9, 17, 24, 39], publishedDaysAgo: 101, basePoolCents: 300000 },
    { offset: -2, mode: "weighted", numbers: [5, 10, 20, 31, 44], publishedDaysAgo: 71, basePoolCents: 320000 },
    { offset: -1, mode: "random", numbers: [8, 14, 22, 30, 45], publishedDaysAgo: 41, basePoolCents: 360000 },
  ];

  const drawRows = drawBlueprint.map((item) => ({
    draw_month: monthStart(item.offset),
    draw_mode: item.mode,
    status: "published",
    drawn_numbers: item.numbers,
    simulated_at: isoDaysFromNow(-(item.publishedDaysAgo + 2)),
    published_at: isoDaysFromNow(-item.publishedDaysAgo),
    jackpot_rollover_cents: 0,
    created_by: adminUser?.id || null,
    updated_at: new Date().toISOString(),
  }));

  drawRows.push({
    draw_month: monthStart(0),
    draw_mode: "weighted",
    status: "draft",
    drawn_numbers: [5, 12, 20, 29, 44],
    simulated_at: null,
    published_at: null,
    jackpot_rollover_cents: 0,
    created_by: adminUser?.id || null,
    updated_at: new Date().toISOString(),
  });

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
  const publishedDrawIds = drawBlueprint.map((item) => drawByMonth.get(monthStart(item.offset))).filter(Boolean);

  if (publishedDrawIds.length === 0) {
    return;
  }

  await db.from("winners").delete().in("draw_id", publishedDrawIds);
  await db.from("draw_entries").delete().in("draw_id", publishedDrawIds);
  await db.from("prize_pools").delete().in("draw_id", publishedDrawIds);

  const subscribers = usersWithIds.filter((item) => item.role === "subscriber");
  const byEmail = new Map(usersWithIds.map((item) => [item.email, item.id]));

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
        matched_count: Math.min(5, Math.max(0, (userIdx + drawIdx) % 3)),
        eligible: true,
      });
    });
  });

  const { error: entryError } = await db.from("draw_entries").insert(entryRows);
  if (entryError) {
    throw new Error(entryError.message);
  }

  const winnerBlueprint = [
    {
      offset: -6,
      winners: [
        { email: "member.active@fairwayimpact.dev", tier: 4, payout: "paid", verification: "approved" },
        { email: "member.trial@fairwayimpact.dev", tier: 3, payout: "paid", verification: "approved" },
      ],
    },
    {
      offset: -5,
      winners: [
        { email: "member.weekend@fairwayimpact.dev", tier: 3, payout: "paid", verification: "approved" },
      ],
    },
    {
      offset: -4,
      winners: [
        { email: "member.pro@fairwayimpact.dev", tier: 5, payout: "paid", verification: "approved" },
        { email: "member.active@fairwayimpact.dev", tier: 4, payout: "paid", verification: "approved" },
        { email: "member.new@fairwayimpact.dev", tier: 3, payout: "paid", verification: "approved" },
      ],
    },
    {
      offset: -3,
      winners: [
        { email: "member.pastdue@fairwayimpact.dev", tier: 4, payout: "pending", verification: "approved" },
        {
          email: "member.canceled@fairwayimpact.dev",
          tier: 3,
          payout: "pending",
          verification: "rejected",
          rejectionReason: "Uploaded screenshot is unclear and does not show full winner ID.",
        },
      ],
    },
    {
      offset: -2,
      winners: [
        { email: "member.active@fairwayimpact.dev", tier: 5, payout: "paid", verification: "approved" },
        { email: "member.pro@fairwayimpact.dev", tier: 4, payout: "paid", verification: "approved" },
        { email: "member.weekend@fairwayimpact.dev", tier: 3, payout: "paid", verification: "approved" },
      ],
    },
    {
      offset: -1,
      winners: [
        {
          email: "member.new@fairwayimpact.dev",
          tier: 4,
          payout: "pending",
          verification: "pending",
          proofUrl: null,
        },
        { email: "member.trial@fairwayimpact.dev", tier: 3, payout: "pending", verification: "approved" },
      ],
    },
  ];

  let rolloverInCents = 0;
  const winnersRows = [];
  const prizePools = [];

  for (const item of drawBlueprint) {
    const drawMonth = monthStart(item.offset);
    const drawId = drawByMonth.get(drawMonth);
    const winnerSpec = winnerBlueprint.find((row) => row.offset === item.offset);
    const specWinners = winnerSpec?.winners || [];

    if (!drawId) {
      continue;
    }

    const tier5Cents = Math.floor((item.basePoolCents * 40) / 100);
    const tier4Cents = Math.floor((item.basePoolCents * 35) / 100);
    const tier3Cents = Math.max(0, item.basePoolCents - tier5Cents - tier4Cents);

    const tier5WinnerIds = specWinners.filter((row) => row.tier === 5).map((row) => byEmail.get(row.email)).filter(Boolean);
    const tier4WinnerIds = specWinners.filter((row) => row.tier === 4).map((row) => byEmail.get(row.email)).filter(Boolean);
    const tier3WinnerIds = specWinners.filter((row) => row.tier === 3).map((row) => byEmail.get(row.email)).filter(Boolean);

    const tier5Each = tier5WinnerIds.length > 0 ? Math.floor((tier5Cents + rolloverInCents) / tier5WinnerIds.length) : 0;
    const tier4Each = tier4WinnerIds.length > 0 ? Math.floor(tier4Cents / tier4WinnerIds.length) : 0;
    const tier3Each = tier3WinnerIds.length > 0 ? Math.floor(tier3Cents / tier3WinnerIds.length) : 0;
    const rolloverOutCents = tier5WinnerIds.length > 0 ? 0 : tier5Cents + rolloverInCents;

    await Promise.all([
      ...tier5WinnerIds.map((userId) => db.from("draw_entries").update({ matched_count: 5 }).eq("draw_id", drawId).eq("user_id", userId)),
      ...tier4WinnerIds.map((userId) => db.from("draw_entries").update({ matched_count: 4 }).eq("draw_id", drawId).eq("user_id", userId)),
      ...tier3WinnerIds.map((userId) => db.from("draw_entries").update({ matched_count: 3 }).eq("draw_id", drawId).eq("user_id", userId)),
    ]);

    const publishedAtIso = isoDaysFromNow(-item.publishedDaysAgo);

    specWinners.forEach((winner) => {
      const userId = byEmail.get(winner.email);

      if (!userId) {
        return;
      }

      const prizeCents = winner.tier === 5
        ? tier5Each
        : winner.tier === 4
          ? tier4Each
          : tier3Each;

      const pending = winner.verification === "pending";
      const rejected = winner.verification === "rejected";
      const hasExplicitProofUrl = Object.prototype.hasOwnProperty.call(winner, "proofUrl");
      const seededProofUrl = hasExplicitProofUrl
        ? winner.proofUrl
        : pending
          ? "https://images.unsplash.com/photo-1556740758-90de374c12ad"
          : "https://images.unsplash.com/photo-1450101499163-c8848c66ca85";

      winnersRows.push({
        draw_id: drawId,
        user_id: userId,
        match_tier: winner.tier,
        prize_cents: prizeCents,
        payout_status: winner.payout,
        verification_status: winner.verification,
        proof_url: seededProofUrl,
        rejection_reason: rejected ? String(winner.rejectionReason || "Proof rejected by admin review") : null,
        reviewed_by: pending ? null : (adminUser?.id || null),
        reviewed_at: pending ? null : isoDaysFromNow(-(item.publishedDaysAgo - 2)),
        paid_at: winner.payout === "paid" ? isoDaysFromNow(-(item.publishedDaysAgo - 3)) : null,
        created_at: publishedAtIso,
      });
    });

    prizePools.push({
      draw_id: drawId,
      active_subscriber_count: 4,
      subscription_pool_cents: item.basePoolCents,
      rollover_in_cents: rolloverInCents,
      tier_5_cents: tier5Cents,
      tier_4_cents: tier4Cents,
      tier_3_cents: tier3Cents,
      rollover_out_cents: rolloverOutCents,
    });

    rolloverInCents = rolloverOutCents;
  }

  const { error: winnersError } = await db.from("winners").insert(winnersRows);
  if (winnersError) {
    throw new Error(winnersError.message);
  }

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

  const rows = [];
  let donationIndex = 1;

  for (let monthOffset = -6; monthOffset <= 0; monthOffset += 1) {
    const monthDate = new Date();
    monthDate.setUTCDate(12);
    monthDate.setUTCHours(11, 30, 0, 0);
    monthDate.setUTCMonth(monthDate.getUTCMonth() + monthOffset);

    subscriberIds.slice(0, 6).forEach((userId, idx) => {
      const donatedAt = new Date(monthDate);
      donatedAt.setUTCDate(8 + ((idx * 3) % 18));
      donatedAt.setUTCHours(10 + (idx % 6), 15, 0, 0);

      rows.push({
        user_id: userId,
        charity_id: charityIds[(idx + Math.abs(monthOffset)) % charityIds.length],
        amount_cents: 12000 + (monthOffset + 7) * 2500 + (idx * 1800),
        currency: "inr",
        note: `Demo seed donation:${donationIndex}`,
        donated_at: donatedAt.toISOString(),
      });

      donationIndex += 1;
    });
  }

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
