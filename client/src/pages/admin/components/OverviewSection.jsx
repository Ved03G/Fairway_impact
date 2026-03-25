import { Link } from "react-router-dom";

function money(cents) {
  return `$${(Number(cents || 0) / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export default function OverviewSection({
  busy,
  month,
  setMonth,
  mode,
  setMode,
  stats,
  simulationPreview,
  winners,
  charities,
  payoutQueue,
  onRunSimulation,
  onPublishDraw,
  onMarkPaid,
  onReviewWinner,
  onTabChange,
}) {
  const topWinners = (winners || []).slice(0, 3);
  const topCharities = (charities || []).slice(0, 3);
  const pending = (payoutQueue || []).filter((item) => item.verification_status === "pending").slice(0, 2);

  return (
    <>
      <header className="mb-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-headline text-4xl font-black tracking-tight">Ecosystem Overview</h2>
            <p className="mt-2 text-sm text-on-surface-variant">Real-time philanthropic performance and user engagement.</p>
          </div>
          <button type="button" className="rounded-full bg-surface-container-high px-6 py-2 text-sm font-bold">
            Export Report
          </button>
        </div>
      </header>

      <section className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-4">
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Total Users</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{stats.totalUsers.toLocaleString()}</h3>
            <span className="text-xs font-bold text-primary">{stats.userGrowthLabel}</span>
          </div>
        </article>

        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Prize Pool Growth</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{money(stats.totalPoolCents)}</h3>
            <span className="text-xs font-bold text-primary">{stats.poolGrowthLabel}</span>
          </div>
        </article>

        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Charity Impact</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{money(stats.charityImpactCents)}</h3>
            <span className="text-xs font-bold text-tertiary">Philanthropic Hub</span>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <div className="pointer-events-none absolute inset-0 opacity-10 gradient-primary" />
          <p className="relative text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Draw Efficiency</p>
          <div className="relative mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{stats.drawEfficiency}%</h3>
            <span className="text-xs font-bold text-primary">Optimized</span>
          </div>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-headline text-2xl font-bold">Winners Queue</h3>
              <Link to="/draws" className="text-xs font-bold text-primary">Open Draws Page</Link>
            </div>

            <ul className="space-y-3">
              {topWinners.length === 0 ? (
                <li className="rounded-xl bg-surface-container-low p-4 text-sm text-on-surface-variant">No winners for selected month yet.</li>
              ) : (
                topWinners.map((winner) => (
                  <li key={winner.id} className="rounded-xl bg-surface-container-low p-4">
                    <p className="font-semibold">{winner.profiles?.full_name || winner.user_id}</p>
                    <p className="text-xs text-on-surface-variant">
                      Tier {winner.match_tier} | {money(winner.prize_cents)} | Verification {winner.verification_status} | Payout {winner.payout_status}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => onReviewWinner(winner.id, "approved")} disabled={busy} className="rounded-lg bg-primary px-3 py-1 text-[10px] font-bold uppercase text-white disabled:opacity-50">Approve</button>
                      <button type="button" onClick={() => onReviewWinner(winner.id, "rejected")} disabled={busy} className="rounded-lg bg-error px-3 py-1 text-[10px] font-bold uppercase text-white disabled:opacity-50">Reject</button>
                      <button type="button" onClick={() => onMarkPaid(winner.id)} disabled={busy} className="rounded-lg bg-on-surface px-3 py-1 text-[10px] font-bold uppercase text-white disabled:opacity-50">Mark Paid</button>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </article>

          <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <h3 className="mb-5 font-headline text-2xl font-bold">Draw Configuration</h3>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Algorithm Logic</label>
                <select value={mode} onChange={(event) => setMode(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                  <option value="random">Pure Random Distribution</option>
                  <option value="weighted">Weighted Impact Algorithm v2.1</option>
                </select>

                <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Draw Month</label>
                <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm" />

                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-primary">Draw Simulation</span>
                    <span className="text-[10px] font-bold text-primary">Stable</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-primary-fixed">
                    <div className="h-full w-2/3 bg-primary" />
                  </div>
                  <p className="mt-2 text-[10px] text-on-surface-variant">Live mode uses backend draw engine and validation safeguards.</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-surface-container-low py-2 text-sm">
                  <span>Eligible Entries</span>
                  <strong>{stats.eligibleEntries.toLocaleString()}</strong>
                </div>
                <div className="flex items-center justify-between border-b border-surface-container-low py-2 text-sm">
                  <span>Confirmed Prize Value</span>
                  <strong className="text-primary">{money(stats.totalPoolCents)}</strong>
                </div>
                <div className="flex items-center justify-between border-b border-surface-container-low py-2 text-sm">
                  <span>Charity Allocation</span>
                  <strong className="text-tertiary">{stats.charityAllocation}%</strong>
                </div>

                <div className="mt-8 flex gap-3">
                  <button type="button" onClick={onRunSimulation} disabled={busy} className="flex-1 rounded-xl bg-surface-container-high py-3 text-sm font-bold disabled:opacity-50">Run Simulation</button>
                  <button type="button" onClick={onPublishDraw} disabled={busy} className="gradient-primary flex-1 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50">Publish Draw</button>
                </div>

                {simulationPreview ? (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Simulation Preview Ready</p>
                    <p className="mt-2 text-xs text-on-surface-variant">
                      Numbers: {(simulationPreview.numbers || []).join(", ")} | Match3: {simulationPreview.summary?.winners?.match3 || 0} | Match4: {simulationPreview.summary?.winners?.match4 || 0} | Match5: {simulationPreview.summary?.winners?.match5 || 0}
                    </p>
                    <p className="mt-2 text-[10px] text-on-surface-variant">
                      Publish uses this preview when month matches.
                    </p>

                    {Array.isArray(simulationPreview.preview?.sampledEntries) && simulationPreview.preview.sampledEntries.length > 0 ? (
                      <ul className="mt-3 space-y-1">
                        {simulationPreview.preview.sampledEntries.slice(0, 5).map((entry) => (
                          <li key={`${entry.user_id}-${entry.matched_count}`} className="text-[10px] text-on-surface-variant">
                            {entry.user_id.slice(0, 8)}... to {entry.matched_count} match
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-[10px] text-on-surface-variant">Run a simulation to preview outcomes before publishing.</p>
                )}
              </div>
            </div>
          </article>
        </div>

        <div className="space-y-8">
          <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-headline text-2xl font-bold">Charity Partners</h3>
              <button type="button" onClick={() => onTabChange?.("charities")} className="text-xs font-bold text-primary">+ Add New</button>
            </div>

            <ul className="space-y-3">
              {topCharities.map((charity) => (
                <li key={charity.id} className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3">
                  <div className="h-11 w-11 overflow-hidden rounded-lg bg-surface-container-high">
                    {charity.image_url ? <img src={charity.image_url} alt={charity.name} className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{charity.name}</p>
                    <p className="text-[10px] text-on-surface-variant">{charity.location || "No location"}</p>
                  </div>
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <h3 className="mb-4 font-headline text-2xl font-bold">Pending Verifications</h3>
            <ul className="space-y-3">
              {pending.length === 0 ? (
                <li className="rounded-xl bg-surface-container-low p-4 text-sm text-on-surface-variant">No pending verification right now.</li>
              ) : (
                pending.map((item) => (
                  <li key={item.id} className="rounded-xl bg-surface-container-low p-4">
                    <p className="text-sm font-bold">{item.profiles?.full_name || item.user_id}</p>
                    <p className="text-[10px] text-on-surface-variant">Tier {item.match_tier} | Prize {money(item.prize_cents)}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => onReviewWinner(item.id, "rejected")} disabled={busy} className="flex-1 rounded-lg bg-error/10 py-2 text-[10px] font-bold uppercase text-error disabled:opacity-50">Reject</button>
                      <button type="button" onClick={() => onReviewWinner(item.id, "approved")} disabled={busy} className="gradient-primary flex-1 rounded-lg py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50">Approve</button>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </article>
        </div>
      </section>
    </>
  );
}
