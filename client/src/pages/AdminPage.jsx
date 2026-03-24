import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPatch, apiPost } from "../lib/api";

export default function AdminPage() {
  const { session } = useAuth();
  const [mode, setMode] = useState("random");
  const [month, setMonth] = useState("");
  const [overview, setOverview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadOverview() {
    if (!session?.access_token) {
      return;
    }

    setError("");

    try {
      const query = month ? `?month=${month}-01` : "";
      const payload = await apiGet(`/api/draws/admin/overview${query}`, session.access_token);
      setOverview(payload);
    } catch (err) {
      setError(err.message || "Failed to load admin overview");
    }
  }

  useEffect(() => {
    loadOverview();
  }, [session]);

  async function runAction(action) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = await apiPost(`/api/draws/${action}`, session.access_token, {
        mode,
        month: month ? `${month}-01` : undefined,
      });

      setMessage(payload.message || `${action} completed`);
      await loadOverview();
    } catch (err) {
      setError(err.message || `${action} failed`);
    } finally {
      setBusy(false);
    }
  }

  async function reviewWinner(winnerId, verificationStatus) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/draws/winners/${winnerId}/review`, session.access_token, { verificationStatus });
      await loadOverview();
    } catch (err) {
      setError(err.message || "Review update failed");
    } finally {
      setBusy(false);
    }
  }

  async function markPaid(winnerId) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/draws/winners/${winnerId}/payout`, session.access_token, { payoutStatus: "paid" });
      await loadOverview();
    } catch (err) {
      setError(err.message || "Payout update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-4">
      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h1 className="text-3xl font-black text-(--ink)">Admin Console</h1>
        <p className="mt-2 text-slate-600">Run draw simulation/publish and manage winner verification + payouts.</p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2"
          >
            <option value="random">Random mode</option>
            <option value="weighted">Weighted mode</option>
          </select>

          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2"
          />

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction("simulate")}
            className="rounded-xl bg-(--ocean) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Simulate draw
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction("publish")}
            className="rounded-xl bg-(--gold) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Publish draw
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={loadOverview}
            className="rounded-xl bg-(--ink) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Current Draw Overview</h2>
        {overview?.draw ? (
          <div className="mt-3 grid gap-2 text-sm text-slate-700">
            <p>Month: {new Date(overview.draw.draw_month).toLocaleDateString()}</p>
            <p>Mode: {overview.draw.draw_mode}</p>
            <p>Status: {overview.draw.status}</p>
            <p>Numbers: {(overview.draw.drawn_numbers || []).join(", ") || "N/A"}</p>
            <p>Rollover: ${((overview.draw.jackpot_rollover_cents || 0) / 100).toFixed(2)}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No draw found for selected month yet.</p>
        )}

        {overview?.prizePool ? (
          <div className="mt-3 rounded-xl bg-(--paper) p-3 text-sm text-slate-700">
            <p>Active subscribers: {overview.prizePool.active_subscriber_count}</p>
            <p>Subscription pool: ${(overview.prizePool.subscription_pool_cents / 100).toFixed(2)}</p>
            <p>Tier 5 / 4 / 3: ${(overview.prizePool.tier_5_cents / 100).toFixed(2)} / ${(overview.prizePool.tier_4_cents / 100).toFixed(2)} / ${(overview.prizePool.tier_3_cents / 100).toFixed(2)}</p>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Winners Management</h2>
        <ul className="mt-3 grid gap-3">
          {(overview?.winners || []).length === 0 ? (
            <li className="text-sm text-slate-600">No winners for selected draw.</li>
          ) : (
            overview.winners.map((winner) => (
              <li key={winner.id} className="rounded-xl bg-(--paper) p-3">
                <p className="font-semibold text-slate-900">
                  {winner.profiles?.full_name || "Subscriber"} - Match {winner.match_tier}
                </p>
                <p className="text-xs text-slate-600">
                  Prize: ${(winner.prize_cents / 100).toFixed(2)} | Verification: {winner.verification_status} | Payout: {winner.payout_status}
                </p>
                {winner.proof_url ? (
                  <a href={winner.proof_url} target="_blank" rel="noreferrer" className="text-xs text-(--ocean)">
                    View proof
                  </a>
                ) : (
                  <p className="text-xs text-amber-700">No proof uploaded yet</p>
                )}

                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => reviewWinner(winner.id, "approved")}
                    className="rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => reviewWinner(winner.id, "rejected")}
                    className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => markPaid(winner.id)}
                    className="rounded-lg bg-(--ink) px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Mark paid
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </section>
  );
}
