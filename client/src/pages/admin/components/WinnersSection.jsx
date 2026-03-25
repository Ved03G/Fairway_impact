function money(cents) {
  return `$${(Number(cents || 0) / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export default function WinnersSection({
  busy,
  winners,
  payoutQueue,
  onMarkPaid,
  onReviewWinner,
}) {
  const pendingVerification = (payoutQueue || []).filter((item) => item.verification_status === "pending");

  return (
    <>
      <header className="mb-8">
        <h1 className="font-headline text-4xl font-black tracking-tight">Winners Management</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Review winners, verify proof submissions, and finalize payout completion.</p>
      </header>

      <section className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Full Winners List</p>
          <h2 className="mt-3 font-headline text-3xl font-black">{winners.length}</h2>
        </article>
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Pending Verification</p>
          <h2 className="mt-3 font-headline text-3xl font-black">{pendingVerification.length}</h2>
        </article>
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Pending Payout</p>
          <h2 className="mt-3 font-headline text-3xl font-black">{winners.filter((item) => item.payout_status === "pending").length}</h2>
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-outline-variant/10 bg-surface-container-lowest shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-surface-container-low">
                <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Winner</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Tier</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Prize</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Verification</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Payout</th>
                <th className="px-6 py-4 text-right text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {winners.length === 0 ? (
                <tr>
                  <td className="px-6 py-5 text-sm text-on-surface-variant" colSpan={6}>No winners yet for selected month.</td>
                </tr>
              ) : (
                winners.map((winner) => (
                  <tr key={winner.id} className="hover:bg-surface-container-low/40">
                    <td className="px-6 py-5">
                      <p className="font-semibold">{winner.profiles?.full_name || winner.user_id}</p>
                      <p className="text-xs text-on-surface-variant">{String(winner.user_id || "").slice(0, 8)}...</p>
                    </td>
                    <td className="px-4 py-5 text-sm font-semibold">{winner.match_tier}</td>
                    <td className="px-4 py-5 text-sm font-semibold text-primary">{money(winner.prize_cents)}</td>
                    <td className="px-4 py-5 text-sm">{winner.verification_status}</td>
                    <td className="px-4 py-5 text-sm">{winner.payout_status}</td>
                    <td className="px-6 py-5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button type="button" onClick={() => onReviewWinner(winner.id, "approved")} disabled={busy} className="rounded-lg bg-primary px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50">
                          Approve
                        </button>
                        <button type="button" onClick={() => onReviewWinner(winner.id, "rejected")} disabled={busy} className="rounded-lg bg-error px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50">
                          Reject
                        </button>
                        <button type="button" onClick={() => onMarkPaid(winner.id)} disabled={busy || winner.payout_status === "paid"} className="rounded-lg bg-on-surface px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50">
                          Mark Paid
                        </button>
                      </div>
                    </td>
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
