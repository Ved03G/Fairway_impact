function money(cents) {
  return `$${(Number(cents || 0) / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export default function DrawSection({
  busy,
  month,
  setMonth,
  mode,
  setMode,
  stats,
  validation,
  simulationPreview,
  onRunSimulation,
  onPublishDraw,
}) {
  const checks = validation?.checks || {};
  const monthLabel = validation?.month
    ? new Date(validation.month).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "Selected Month";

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
              <button type="button" onClick={onPublishDraw} disabled={busy} className="gradient-primary rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50">
                Publish Draw
              </button>
            </div>

            <p className="text-xs text-on-surface-variant">
              Simulation is preview-only and never saved. Publish is the only final write action.
            </p>
          </div>
        </article>

        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Simulation Preview</h2>

          {simulationPreview ? (
            <div className="mt-5 space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-primary">Preview Ready</p>
              <p className="text-sm text-on-surface-variant">Numbers: {(simulationPreview.numbers || []).join(", ")}</p>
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
        </div>
      </section>
    </>
  );
}
