import { formatInrFromCents } from "../../../lib/currency";

function money(cents) {
  return formatInrFromCents(cents, { maximumFractionDigits: 0 });
}

function formatDrawMonth(value) {
  if (!value) {
    return "Not published yet";
  }

  return new Date(value).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function formatActivityTime(value) {
  if (!value) {
    return "";
  }

  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function OverviewSection({
  stats,
  alerts,
  activityFeed,
  drawSnapshot,
}) {
  const draw = drawSnapshot?.draw || null;
  const winners = Array.isArray(drawSnapshot?.winners) ? drawSnapshot.winners : [];
  const prizePool = drawSnapshot?.prizePool || null;
  const match3 = winners.filter((item) => item.match_tier === 3).length;
  const match4 = winners.filter((item) => item.match_tier === 4).length;
  const match5 = winners.filter((item) => item.match_tier === 5).length;
  const rolloverOut = Number(prizePool?.rollover_out_cents || 0);
  const publishedAt = draw?.published_at ? new Date(draw.published_at).toLocaleDateString() : "N/A";

  return (
    <>
      <header className="mb-10">
        <div>
          <h2 className="font-headline text-4xl font-black tracking-tight">Admin Overview</h2>
          <p className="mt-2 text-sm text-on-surface-variant">Use the dedicated tabs for operations. This page surfaces platform health at a glance.</p>
        </div>
      </header>

      <section className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-4">
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Total Users</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{stats.totalUsers.toLocaleString()}</h3>
            <span className="text-xs font-bold text-primary">{stats.userGrowthLabel}</span>
          </div>
          <p className="mt-2 text-xs text-on-surface-variant">MoM active subscriber change</p>
        </article>

        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Prize Pool Total</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{money(stats.totalPoolCents)}</h3>
            <span className="text-xs font-bold text-primary">{stats.poolGrowthLabel}</span>
          </div>
          <p className="mt-2 text-xs text-on-surface-variant">Compared with previous month</p>
        </article>

        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Charity Impact</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{money(stats.charityImpactCents)}</h3>
            <span className="text-xs font-bold text-tertiary">Philanthropic Hub</span>
          </div>
          <p className="mt-2 text-xs text-on-surface-variant">Direct donations tracked in DB</p>
        </article>

        <article className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <div className="pointer-events-none absolute inset-0 opacity-10 gradient-primary" />
          <p className="relative text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Draw Integrity</p>
          <div className="relative mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{stats.drawEfficiency}%</h3>
            <span className="text-xs font-bold text-primary">Validated</span>
          </div>
        </article>
      </section>

      <section className="space-y-6">
        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h3 className="font-headline text-2xl font-bold">Action Required</h3>
          <div className="mt-4 space-y-2 text-sm text-on-surface-variant">
            <p>
              {Number(alerts?.pendingVerificationCount || 0).toLocaleString()} winners pending verification
            </p>
            <p>
              {Number(alerts?.pendingPayoutCount || 0).toLocaleString()} payouts pending
            </p>
            <p>
              {Number(alerts?.failedPaymentsCount || 0).toLocaleString()} users with failed payments
            </p>
          </div>
        </article>

        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h3 className="font-headline text-2xl font-bold">Current Draw Snapshot</h3>
          <div className="mt-4 space-y-2 text-sm text-on-surface-variant">
            <p>
              Month: <strong className="text-on-surface">{formatDrawMonth(draw?.draw_month)}</strong>
            </p>
            <p>
              Mode: <strong className="text-on-surface">{draw?.draw_mode === "weighted" ? "Weighted Impact" : draw?.draw_mode ? "Pure Random" : "N/A"}</strong>
            </p>
            <p>
              Numbers: <strong className="text-on-surface">{Array.isArray(draw?.drawn_numbers) && draw.drawn_numbers.length ? `[${draw.drawn_numbers.join(", ")}]` : "Not available"}</strong>
            </p>
            <p>
              Published at: <strong className="text-on-surface">{publishedAt}</strong>
            </p>
            <p>
              Winners: <strong className="text-on-surface">3-match {match3}, 4-match {match4}, 5-match {match5}</strong>
            </p>
            <p>
              5-match outcome: <strong className="text-on-surface">{match5 > 0 ? "Jackpot won" : `Rolled over ${money(rolloverOut)}`}</strong>
            </p>
          </div>
        </article>

        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h3 className="font-headline text-2xl font-bold">Recent Activity</h3>
          {activityFeed?.length ? (
            <ul className="mt-4 space-y-3 text-sm text-on-surface-variant">
              {activityFeed.map((item) => (
                <li key={item.id} className="rounded-xl bg-surface-container-low px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-on-surface">{item.message}</p>
                    <span className="rounded-full bg-surface-container px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">{item.type}</span>
                  </div>
                  <p className="mt-1 text-xs">{formatActivityTime(item.createdAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-on-surface-variant">No recent activity yet.</p>
          )}
        </article>
      </section>
    </>
  );
}
