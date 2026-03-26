import { formatInrFromCents } from "../../../lib/currency";

function money(cents) {
  return formatInrFromCents(cents, { maximumFractionDigits: 0 });
}

function monthInputFromIso(value) {
  if (!value) {
    return "";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(value) {
  if (!value) {
    return "N/A";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "N/A";
  }

  return parsed.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function ReportsSection({ stats, monthlyReport, previousReport, month, setMonth, availableDrawMonths }) {
  const summary = monthlyReport?.summary || {};
  const previousSummary = previousReport?.summary || {};
  const winnerCount = Number(summary.winnerCount || 0);
  const paidCount = Number(summary.paidCount || 0);
  const pendingVerificationCount = Number(summary.pendingVerificationCount || 0);
  const payoutCompletionPercent = winnerCount > 0 ? Math.round((paidCount / winnerCount) * 100) : 0;
  const verificationPendingPercent = winnerCount > 0 ? Math.round((pendingVerificationCount / winnerCount) * 100) : 0;

  const drawStats = [
    { label: "Draw Status", value: String(summary.drawStatus || "not_created") },
    { label: "Winner Count", value: Number(summary.winnerCount || 0).toLocaleString() },
    { label: "Pending Verification", value: Number(summary.pendingVerificationCount || 0).toLocaleString() },
    { label: "Pending Payout", value: Number(summary.pendingPayoutCount || 0).toLocaleString() },
  ];

  const resolvedMonth = monthlyReport?.resolvedMonth || monthlyReport?.month || null;
  const requestedMonth = monthlyReport?.requestedMonth || null;
  const monthOptions = Array.isArray(availableDrawMonths) ? availableDrawMonths : [];

  return (
    <>
      <header className="mb-8">
        <h1 className="font-headline text-4xl font-black tracking-tight">Reports & Analytics</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Monthly performance covering users, prize pools, charity contributions, and draw outcomes.</p>
        <div className="mt-4 flex flex-col gap-2 sm:max-w-sm">
          <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Analytics Month</label>
          <select
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="rounded-xl bg-surface-container-low px-4 py-3 text-sm"
          >
            {monthOptions.length === 0 ? <option value="">No draw months found</option> : null}
            {monthOptions.map((item) => {
              const optionValue = monthInputFromIso(item.draw_month);
              return (
                <option key={item.id} value={optionValue}>
                  {optionValue || "N/A"} ({item.status}, winners: {Number(item.winner_count || 0)})
                </option>
              );
            })}
          </select>
          <p className="text-xs text-on-surface-variant">
            Showing: {monthLabel(resolvedMonth)}
            {requestedMonth ? ` (requested ${monthLabel(requestedMonth)})` : ""}
          </p>
        </div>
      </header>

      <section className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-4">
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Total Users</p>
          <h2 className="mt-3 font-headline text-3xl font-black">{stats.totalUsers.toLocaleString()}</h2>
        </article>
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Total Prize Pool</p>
          <h2 className="mt-3 font-headline text-3xl font-black">{money(summary.totalPoolCents || 0)}</h2>
        </article>
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Charity Contributions</p>
          <h2 className="mt-3 font-headline text-3xl font-black">{money(summary.independentDonationTotalCents || 0)}</h2>
        </article>
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Pool Growth</p>
          <h2 className="mt-3 font-headline text-3xl font-black text-primary">{stats.poolGrowthLabel}</h2>
        </article>
      </section>

      <section className="mb-8 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <h2 className="font-headline text-2xl font-bold">Draw Statistics</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-4">
          {drawStats.map((item) => (
            <article key={item.label} className="rounded-xl bg-surface-container-low p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">{item.label}</p>
              <p className="mt-2 text-lg font-bold">{item.value}</p>
            </article>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Payout Completion</p>
            <p className="mt-2 text-lg font-bold text-primary">{payoutCompletionPercent}%</p>
            <p className="text-xs text-on-surface-variant">{paidCount} of {winnerCount} winners marked paid</p>
          </article>
          <article className="rounded-xl bg-surface-container-low p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Verification Pending</p>
            <p className="mt-2 text-lg font-bold text-tertiary">{verificationPendingPercent}%</p>
            <p className="text-xs text-on-surface-variant">{pendingVerificationCount} winners still waiting review</p>
          </article>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Pool Allocation</h2>
          <ul className="mt-4 space-y-2 text-sm text-on-surface-variant">
            <li>Tier 5 allocation: <strong className="text-on-surface">{money(summary.tier5Cents || 0)}</strong></li>
            <li>Tier 4 allocation: <strong className="text-on-surface">{money(summary.tier4Cents || 0)}</strong></li>
            <li>Tier 3 allocation: <strong className="text-on-surface">{money(summary.tier3Cents || 0)}</strong></li>
            <li>Rollover in: <strong className="text-on-surface">{money(summary.rolloverInCents || 0)}</strong></li>
            <li>Rollover out: <strong className="text-on-surface">{money(summary.rolloverOutCents || 0)}</strong></li>
          </ul>
        </article>

        <article className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Month-over-Month</h2>
          <ul className="mt-4 space-y-2 text-sm text-on-surface-variant">
            <li>Previous pool: <strong className="text-on-surface">{money(previousSummary.totalPoolCents || 0)}</strong></li>
            <li>Current pool: <strong className="text-on-surface">{money(summary.totalPoolCents || 0)}</strong></li>
            <li>Previous active subscribers: <strong className="text-on-surface">{Number(previousSummary.activeSubscribers || 0).toLocaleString()}</strong></li>
            <li>Current active subscribers: <strong className="text-on-surface">{Number(summary.activeSubscribers || 0).toLocaleString()}</strong></li>
          </ul>
        </article>
      </section>

      <section className="mt-8 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <h2 className="font-headline text-2xl font-bold">Charity Contribution Totals</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-surface-container-low">
                <th className="px-4 py-3 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Charity</th>
                <th className="px-4 py-3 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Amount</th>
                <th className="px-4 py-3 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Donations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {(monthlyReport?.charityTotals || []).length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-sm text-on-surface-variant" colSpan={3}>No donation totals for selected month.</td>
                </tr>
              ) : (
                (monthlyReport.charityTotals || []).map((row) => (
                  <tr key={row.charityId}>
                    <td className="px-4 py-4 text-sm font-semibold">{row.charityName}</td>
                    <td className="px-4 py-4 text-sm">{money(row.amountCents)}</td>
                    <td className="px-4 py-4 text-sm">{row.count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
