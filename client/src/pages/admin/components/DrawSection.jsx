import { formatInrFromCents } from "../../../lib/currency";

function money(cents) {
  return formatInrFromCents(cents, { maximumFractionDigits: 0 });
}

export default function DrawSection({
  busy,
  month,
  setMonth,
  availableDrawMonths,
  mode,
  setMode,
  stats,
  validation,
  winners,
  simulationPreview,
  onRunSimulation,
  onPublishDraw,
}) {
  const checks = validation?.checks || {};
  const monthAlreadyPublished = Boolean(checks.published);
  const monthLabel = validation?.month
    ? new Date(validation.month).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "Selected Month";

  const previewBasePool = Number(simulationPreview?.summary?.basePoolCents || validation?.prizePool?.subscription_pool_cents || 0);
  const previewRolloverIn = Number(simulationPreview?.summary?.rolloverInCents || validation?.prizePool?.rollover_in_cents || 0);
  const tier5Pool = Number(simulationPreview?.summary?.tiers?.match5PoolCents || validation?.prizePool?.tier_5_cents || 0);
  const tier4Pool = Number(simulationPreview?.summary?.tiers?.match4PoolCents || validation?.prizePool?.tier_4_cents || 0);
  const tier3Pool = Number(simulationPreview?.summary?.tiers?.match3PoolCents || validation?.prizePool?.tier_3_cents || 0);
  const jackpotAvailable = Number(simulationPreview?.summary?.tiers?.match5JackpotAvailableCents || tier5Pool + previewRolloverIn);
  const winnerList = Array.isArray(winners) ? winners : [];
  const match5Winners = winnerList.filter((item) => item.match_tier === 5);
  const match4Winners = winnerList.filter((item) => item.match_tier === 4);
  const match3Winners = winnerList.filter((item) => item.match_tier === 3);
  const match5Each = match5Winners.length > 0 ? Number(match5Winners[0]?.prize_cents || 0) : 0;
  const match4Each = match4Winners.length > 0 ? Number(match4Winners[0]?.prize_cents || 0) : 0;
  const match3Each = match3Winners.length > 0 ? Number(match3Winners[0]?.prize_cents || 0) : 0;
  const noWinners = match3Winners.length + match4Winners.length + match5Winners.length === 0;
  const onlyThreeMatch = match3Winners.length > 0 && match4Winners.length === 0 && match5Winners.length === 0;
  const drawHistory = Array.isArray(availableDrawMonths) ? availableDrawMonths : [];

  return (
    <>
      <header className="mb-8">
        <h1 className="font-headline text-4xl font-black tracking-tight">Draw Management</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Configure logic, run preview-only simulations, and publish official monthly results.</p>
      </header>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Draw Configuration</h2>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Browse Draw Months</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {drawHistory.length === 0 ? (
                  <span className="rounded-lg bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">No draw history found</span>
                ) : (
                  drawHistory.slice(0, 8).map((item) => {
                    const monthKey = String(item.draw_month || "").slice(0, 7);
                    const active = monthKey === month;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setMonth(monthKey)}
                        className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-widest ${
                          active ? "bg-primary text-white" : "bg-surface-container-low text-on-surface"
                        }`}
                      >
                        {monthKey || "N/A"} ({item.status})
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Algorithm Logic</label>
              <select value={mode} onChange={(event) => setMode(event.target.value)} className="mt-2 w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <option value="random">Pure Random Distribution</option>
                <option value="weighted">Weighted Impact Algorithm</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Draw Month</label>
              <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="mt-2 w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm" />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3">
              <button type="button" onClick={onRunSimulation} disabled={busy} className="rounded-xl bg-surface-container-high py-3 text-sm font-bold disabled:opacity-50">
                Run Simulation
              </button>
              <button type="button" onClick={onPublishDraw} disabled={busy || monthAlreadyPublished} className="gradient-primary rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50">
                Publish Draw
              </button>
            </div>

            <p className="text-xs text-on-surface-variant">
              Simulation is preview-only and never saved. Publish is the only final write action.
            </p>
            {monthAlreadyPublished ? (
              <p className="text-xs font-semibold text-amber-700">
                Draw already published for this month. Choose another month to publish.
              </p>
            ) : null}
          </div>
        </article>

        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Simulation Preview</h2>

          {simulationPreview ? (
            <div className="mt-5 space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-primary">Preview Ready</p>
              <p className="text-sm text-on-surface-variant">Numbers: {(simulationPreview.numbers || []).join(", ")}</p>
              <p className="text-sm text-on-surface-variant">
                Algorithm: {simulationPreview.summary?.algorithm?.key === "weighted_impact" ? "Weighted Impact" : "Pure Random"}
              </p>
              {simulationPreview.summary?.algorithm?.key === "weighted_impact" ? (
                <p className="text-sm text-on-surface-variant">
                  Impact score avg: {Number(simulationPreview.summary?.algorithm?.averageImpactScore || 0).toFixed(3)} | Total weight: {Number(simulationPreview.summary?.algorithm?.totalImpactWeight || 0).toLocaleString()}
                </p>
              ) : null}
              <p className="text-sm text-on-surface-variant">
                Winners summary: Match3 {simulationPreview.summary?.winners?.match3 || 0}, Match4 {simulationPreview.summary?.winners?.match4 || 0}, Match5 {simulationPreview.summary?.winners?.match5 || 0}
              </p>
              <p className="text-sm text-on-surface-variant">Projected Pool: {money(simulationPreview.summary?.basePoolCents || 0)}</p>
            </div>
          ) : (
            <p className="mt-5 text-sm text-on-surface-variant">Run a simulation to preview generated numbers and winner distribution.</p>
          )}

          <div className="mt-5 rounded-xl bg-surface-container-low p-4">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Live Draw Stats</p>
            <p className="mt-2 text-sm">Eligible entries: <strong>{stats.eligibleEntries.toLocaleString()}</strong></p>
            <p className="mt-1 text-sm">Confirmed prize value: <strong>{money(stats.totalPoolCents)}</strong></p>
            <p className="mt-1 text-sm">Charity allocation ratio: <strong>{stats.charityAllocation}%</strong></p>
          </div>

          <div className="mt-5 rounded-xl bg-surface-container-low p-4">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Prize Distribution (40/35/25)</p>
            <p className="mt-2 text-sm">Base prize pool: <strong>{money(previewBasePool)}</strong></p>
            <p className="mt-1 text-sm">5-match pool (40%): <strong>{money(tier5Pool)}</strong></p>
            <p className="mt-1 text-sm">4-match pool (35%): <strong>{money(tier4Pool)}</strong></p>
            <p className="mt-1 text-sm">3-match pool (25%): <strong>{money(tier3Pool)}</strong></p>
            <p className="mt-1 text-sm">Jackpot available: <strong>{money(jackpotAvailable)}</strong></p>
          </div>
        </article>
      </section>

      <section className="mt-8 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <h2 className="font-headline text-2xl font-bold">Month Validation</h2>
        <p className="mt-1 text-sm text-on-surface-variant">Integrity checks for {monthLabel}.</p>

        <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Draw Exists</p>
            <p className="mt-2 text-lg font-bold">{checks.drawExists ? "Yes" : "No"}</p>
          </div>
          <div className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Published</p>
            <p className="mt-2 text-lg font-bold">{checks.published ? "Yes" : "No"}</p>
          </div>
          <div className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Prize Pool Row</p>
            <p className="mt-2 text-lg font-bold">{checks.hasPrizePoolRow ? "Present" : "Missing"}</p>
          </div>
          <div className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Rollover Logic</p>
            <p className="mt-2 text-lg font-bold">{checks.rolloverExpectedWhenNoTier5 ? "Pass" : "Review"}</p>
          </div>
          <div className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Split Integrity</p>
            <p className="mt-2 text-lg font-bold">
              {checks.distributionTotalsMatchPool && checks.distributionMatchesConfiguredSplit ? "Pass" : "Review"}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <h2 className="font-headline text-2xl font-bold">Draw Summary</h2>
        <p className="mt-1 text-sm text-on-surface-variant">Automatic payout snapshot for this month.</p>

        <div className="mt-5 space-y-2 text-sm text-on-surface-variant">
          <p>Total Pool: <strong className="text-on-surface">{money(previewBasePool)}</strong></p>
          <p>
            3-match: {match3Winners.length} winner{match3Winners.length === 1 ? "" : "s"}
            {match3Winners.length > 0 ? `, ${money(match3Each)} each` : ""}
          </p>
          <p>
            4-match: {match4Winners.length} winner{match4Winners.length === 1 ? "" : "s"}
            {match4Winners.length > 0 ? `, ${money(match4Each)} each` : ""}
          </p>
          <p>
            5-match: {match5Winners.length} winner{match5Winners.length === 1 ? "" : "s"}
            {match5Winners.length > 0 ? `, ${money(match5Each)} each` : `, rollover ${money(Number(validation?.prizePool?.rollover_out_cents || 0))}`}
          </p>
        </div>

        {noWinners ? (
          <p className="mt-4 rounded-xl bg-primary/10 p-3 text-sm font-semibold text-primary">
            No winners this month. Jackpot increased for next draw.
          </p>
        ) : null}

        {onlyThreeMatch ? (
          <p className="mt-4 rounded-xl bg-tertiary/10 p-3 text-sm font-semibold text-tertiary">
            Only 3-match winners this month. Jackpot rolled over.
          </p>
        ) : null}
      </section>
    </>
  );
}
