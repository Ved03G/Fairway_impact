import { useMemo, useState } from "react";
import { formatInrFromCents } from "../../../lib/currency";

function money(cents) {
  return formatInrFromCents(cents, { maximumFractionDigits: 0 });
}

export default function WinnersSection({
  busy,
  winners,
  payoutQueue,
  availableDrawMonths,
  monthFilter,
  onMonthFilterChange,
  onMarkPaid,
  onReviewWinner,
}) {
  const [filter, setFilter] = useState("all");
  const drawMonths = Array.isArray(availableDrawMonths) ? availableDrawMonths : [];
  const pendingVerification = (payoutQueue || []).filter((item) => item.verification_status === "pending");
  const filteredWinners = useMemo(() => {
    if (filter === "all") {
      return winners;
    }

    if (filter === "pending") {
      return winners.filter((item) => item.verification_status === "pending");
    }

    if (filter === "approved") {
      return winners.filter((item) => item.verification_status === "approved" && item.payout_status === "pending");
    }

    if (filter === "paid") {
      return winners.filter((item) => item.payout_status === "paid");
    }

    if (filter === "rejected") {
      return winners.filter((item) => item.verification_status === "rejected");
    }

    return winners;
  }, [filter, winners]);

  function rejectWithReason(winnerId) {
    const reason = window.prompt("Enter rejection reason:", "Invalid or unclear proof screenshot");

    if (reason === null) {
      return;
    }

    const trimmed = reason.trim();

    if (!trimmed) {
      return;
    }

    onReviewWinner(winnerId, "rejected", trimmed);
  }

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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/10 px-6 py-4">
          <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Winner Verification Queue</p>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={monthFilter}
              onChange={(event) => onMonthFilterChange(event.target.value)}
              className="rounded-md bg-surface-container-low px-3 py-2 text-[11px] font-semibold uppercase tracking-widest"
            >
              <option value="">All Months</option>
              {drawMonths.map((item) => {
                const monthKey = String(item.draw_month || "").slice(0, 7);
                return (
                  <option key={item.id} value={monthKey}>
                    {monthKey || "N/A"} ({item.status})
                  </option>
                );
              })}
            </select>

            <div className="flex flex-wrap gap-2">
              {[
                { key: "all", label: "All" },
                { key: "pending", label: "Pending" },
                { key: "approved", label: "Approved" },
                { key: "paid", label: "Paid" },
                { key: "rejected", label: "Rejected" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`rounded-md px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest ${
                    filter === item.key ? "bg-primary text-white" : "bg-surface-container-low text-on-surface"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="border-b border-outline-variant/10 bg-surface-container-low px-6 py-3 text-xs text-on-surface-variant">
          Verification flow: open View Proof, then Approve or Reject (with reason), then Mark Paid only after approval.
        </div>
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
              {filteredWinners.length === 0 ? (
                <tr>
                  <td className="px-6 py-5 text-sm text-on-surface-variant" colSpan={6}>No winners found for current filters.</td>
                </tr>
              ) : (
                filteredWinners.map((winner) => {
                    const hasProof = Boolean(winner.proof_url || winner.proof_access_url);
                    const canReview = (
                      !busy
                      && hasProof
                      && winner.verification_status === "pending"
                      && winner.payout_status !== "paid"
                    );
                    const canMarkPaid = (
                      !busy
                      && winner.verification_status === "approved"
                      && winner.payout_status === "pending"
                    );

                    return (
                  <tr key={winner.id} className="hover:bg-surface-container-low/40">
                    <td className="px-6 py-5">
                      <p className="font-semibold">{winner.profiles?.full_name || winner.user_id}</p>
                      <p className="text-xs text-on-surface-variant">{String(winner.user_id || "").slice(0, 8)}...</p>
                      {winner.proof_access_url ? (
                        <a
                          href={winner.proof_access_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-[10px] font-bold uppercase tracking-widest text-primary underline-offset-2 hover:underline"
                        >
                          View Proof
                        </a>
                      ) : (
                        <p className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-amber-700">Proof Pending</p>
                      )}
                    </td>
                    <td className="px-4 py-5 text-sm font-semibold">{winner.match_tier}</td>
                    <td className="px-4 py-5 text-sm font-semibold text-primary">{money(winner.prize_cents)}</td>
                    <td className="px-4 py-5 text-sm">{winner.verification_status}</td>
                    <td className="px-4 py-5 text-sm">{winner.payout_status}</td>
                    <td className="px-6 py-5 text-right">
                      {winner.verification_status === "rejected" && winner.rejection_reason ? (
                        <p className="mb-2 max-w-xs text-right text-[10px] font-semibold text-error">
                          Reason: {winner.rejection_reason}
                        </p>
                      ) : null}
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onReviewWinner(winner.id, "approved")}
                          disabled={!canReview}
                          className="rounded-lg bg-primary px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectWithReason(winner.id)}
                          disabled={!canReview}
                          className="rounded-lg bg-red-600 px-3 py-2 text-[10px] font-bold uppercase text-white disabled:bg-red-200 disabled:text-red-700"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkPaid(winner.id)}
                          disabled={!canMarkPaid}
                          className="rounded-lg bg-on-surface px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                        >
                          Mark Paid
                        </button>
                      </div>
                    </td>
                  </tr>
                    );
                  }
                )
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
