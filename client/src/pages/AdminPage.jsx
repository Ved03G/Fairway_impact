import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPatch, apiPost } from "../lib/api";

export default function AdminPage() {
  const { session } = useAuth();
  const [mode, setMode] = useState("random");
  const [month, setMonth] = useState("");
  const [winnerSearch, setWinnerSearch] = useState("");
  const [winnerVerificationFilter, setWinnerVerificationFilter] = useState("");
  const [winnerPayoutFilter, setWinnerPayoutFilter] = useState("");
  const [overview, setOverview] = useState(null);
  const [validation, setValidation] = useState(null);
  const [subscribers, setSubscribers] = useState([]);
  const [subscriberSearch, setSubscriberSearch] = useState("");
  const [subscriberRoleFilter, setSubscriberRoleFilter] = useState("");
  const [subscriberStatusFilter, setSubscriberStatusFilter] = useState("");
  const [charities, setCharities] = useState([]);
  const [charityDraft, setCharityDraft] = useState({
    name: "",
    slug: "",
    description: "",
    location: "",
    websiteUrl: "",
    imageUrl: "",
    isFeatured: false,
    isActive: true,
  });
  const [payoutQueue, setPayoutQueue] = useState([]);
  const [payoutSearch, setPayoutSearch] = useState("");
  const [payoutVerificationFilter, setPayoutVerificationFilter] = useState("");
  const [payoutStatusFilter, setPayoutStatusFilter] = useState("");
  const [monthlyReport, setMonthlyReport] = useState(null);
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
      const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : "");
      if (winnerSearch.trim()) {
        params.set("search", winnerSearch.trim());
      }
      if (winnerVerificationFilter) {
        params.set("verificationStatus", winnerVerificationFilter);
      }
      if (winnerPayoutFilter) {
        params.set("payoutStatus", winnerPayoutFilter);
      }
      const payload = await apiGet(`/api/draws/admin/overview?${params.toString()}`, session.access_token);
      setOverview(payload);
    } catch (err) {
      setError(err.message || "Failed to load admin overview");
    }
  }

  async function loadValidation() {
    if (!session?.access_token) {
      return;
    }

    try {
      const query = month ? `?month=${month}-01` : "";
      const payload = await apiGet(`/api/draws/admin/month-validation${query}`, session.access_token);
      setValidation(payload);
    } catch (err) {
      setError(err.message || "Failed to load monthly validation");
    }
  }

  async function loadSubscribers() {
    if (!session?.access_token) {
      return;
    }

    try {
      const params = new URLSearchParams();
      if (subscriberSearch.trim()) {
        params.set("search", subscriberSearch.trim());
      }
      if (subscriberRoleFilter) {
        params.set("role", subscriberRoleFilter);
      }
      if (subscriberStatusFilter) {
        params.set("subscriptionStatus", subscriberStatusFilter);
      }

      const payload = await apiGet(`/api/admin/subscribers?${params.toString()}`, session.access_token);
      setSubscribers(payload.items || []);
    } catch (err) {
      setError(err.message || "Failed to load subscribers");
    }
  }

  async function loadCharities() {
    if (!session?.access_token) {
      return;
    }

    try {
      const payload = await apiGet("/api/admin/charities", session.access_token);
      setCharities(payload.items || []);
    } catch (err) {
      setError(err.message || "Failed to load charities");
    }
  }

  async function loadPayoutQueue() {
    if (!session?.access_token) {
      return;
    }

    try {
      const params = new URLSearchParams();
      if (payoutSearch.trim()) {
        params.set("search", payoutSearch.trim());
      }
      if (payoutVerificationFilter) {
        params.set("verificationStatus", payoutVerificationFilter);
      }
      if (payoutStatusFilter) {
        params.set("payoutStatus", payoutStatusFilter);
      }

      const payload = await apiGet(`/api/admin/payouts?${params.toString()}`, session.access_token);
      setPayoutQueue(payload.items || []);
    } catch (err) {
      setError(err.message || "Failed to load payout queue");
    }
  }

  async function loadMonthlyReport() {
    if (!session?.access_token) {
      return;
    }

    try {
      const query = month ? `?month=${month}-01` : "";
      const payload = await apiGet(`/api/admin/reports/monthly${query}`, session.access_token);
      setMonthlyReport(payload);
    } catch (err) {
      setError(err.message || "Failed to load monthly report");
    }
  }

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }

    loadOverview();
    loadValidation();
    loadSubscribers();
    loadCharities();
    loadPayoutQueue();
    loadMonthlyReport();
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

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
      await loadValidation();
      await loadMonthlyReport();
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
      await loadPayoutQueue();
      await loadMonthlyReport();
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
      await loadPayoutQueue();
      await loadMonthlyReport();
    } catch (err) {
      setError(err.message || "Payout update failed");
    } finally {
      setBusy(false);
    }
  }

  async function updateSubscriberRole(userId, role) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/admin/subscribers/${userId}`, session.access_token, { role });
      await loadSubscribers();
      setMessage("Subscriber role updated");
    } catch (err) {
      setError(err.message || "Failed to update role");
    } finally {
      setBusy(false);
    }
  }

  async function createCharity(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPost("/api/admin/charities", session.access_token, charityDraft);
      setCharityDraft({
        name: "",
        slug: "",
        description: "",
        location: "",
        websiteUrl: "",
        imageUrl: "",
        isFeatured: false,
        isActive: true,
      });
      await loadCharities();
      setMessage("Charity created");
    } catch (err) {
      setError(err.message || "Failed to create charity");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCharityFlag(charityId, updates) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/admin/charities/${charityId}`, session.access_token, updates);
      await loadCharities();
    } catch (err) {
      setError(err.message || "Failed to update charity");
    } finally {
      setBusy(false);
    }
  }

  async function refreshAll() {
    await Promise.all([
      loadOverview(),
      loadValidation(),
      loadSubscribers(),
      loadCharities(),
      loadPayoutQueue(),
      loadMonthlyReport(),
    ]);
  }

  return (
    <section className="grid gap-4">
      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h1 className="text-3xl font-black text-(--ink)">Admin Console</h1>
        <p className="mt-2 text-slate-600">Run draws, validate monthly data, manage subscribers/charities, and clear payout queue.</p>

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
            onClick={refreshAll}
            className="rounded-xl bg-(--ink) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={winnerSearch}
            onChange={(e) => setWinnerSearch(e.target.value)}
            placeholder="Winner search (name or user id)"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <select
            value={winnerVerificationFilter}
            onChange={(e) => setWinnerVerificationFilter(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          >
            <option value="">All verification</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <select
            value={winnerPayoutFilter}
            onChange={(e) => setWinnerPayoutFilter(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          >
            <option value="">All payouts</option>
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={loadOverview}
            className="rounded-xl bg-(--ocean) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Apply winner filters
          </button>
        </div>

        {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Monthly Validation</h2>
        {!validation?.draw ? (
          <p className="mt-2 text-sm text-slate-600">No draw exists for selected month yet.</p>
        ) : (
          <div className="mt-3 grid gap-2 text-sm text-slate-700">
            <p>Published: {validation.checks?.published ? "Yes" : "No"}</p>
            <p>Entries rows: {validation.counts?.entries ?? 0}</p>
            <p>Winners rows: {validation.counts?.winners ?? 0}</p>
            <p>Tier-5 winners: {validation.counts?.tier5Winners ?? 0}</p>
            <p>Has prize pool row: {validation.checks?.hasPrizePoolRow ? "Yes" : "No"}</p>
            <p>Rollover rule valid: {validation.checks?.rolloverExpectedWhenNoTier5 ? "Yes" : "No"}</p>
            <p>
              Rollover carried to next month: {validation.checks?.rolloverCarriedToNextMonth === null ? "N/A" : validation.checks?.rolloverCarriedToNextMonth ? "Yes" : "No"}
            </p>
          </div>
        )}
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
                {winner.proof_access_url ? (
                  <a href={winner.proof_access_url} target="_blank" rel="noreferrer" className="text-xs text-(--ocean)">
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

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Subscriber Management</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={subscriberSearch}
            onChange={(e) => setSubscriberSearch(e.target.value)}
            placeholder="Search by name or user id"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <select
            value={subscriberRoleFilter}
            onChange={(e) => setSubscriberRoleFilter(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          >
            <option value="">All roles</option>
            <option value="subscriber">Subscriber</option>
            <option value="admin">Admin</option>
          </select>
          <select
            value={subscriberStatusFilter}
            onChange={(e) => setSubscriberStatusFilter(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          >
            <option value="">All subscription statuses</option>
            <option value="active">Active</option>
            <option value="trialing">Trialing</option>
            <option value="canceled">Canceled</option>
            <option value="past_due">Past due</option>
            <option value="inactive">Inactive</option>
            <option value="none">No subscription</option>
          </select>
          <button
            type="button"
            onClick={loadSubscribers}
            className="rounded-xl bg-(--ink) px-3 py-2 text-sm font-semibold text-white"
          >
            Apply subscriber filters
          </button>
        </div>

        <ul className="mt-3 grid gap-2">
          {subscribers.length === 0 ? (
            <li className="text-sm text-slate-600">No subscribers found.</li>
          ) : (
            subscribers.map((item) => (
              <li key={item.id} className="rounded-xl bg-(--paper) p-3 text-sm">
                <p className="font-semibold text-slate-900">{item.full_name || "Unnamed"}</p>
                <p className="text-xs text-slate-600">{item.id}</p>
                <p className="text-xs text-slate-600">
                  Role: {item.role} | Subscription: {item.subscription?.status || "none"}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateSubscriberRole(item.id, "subscriber")}
                    className="rounded-lg bg-slate-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Set subscriber
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateSubscriberRole(item.id, "admin")}
                    className="rounded-lg bg-emerald-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Set admin
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Charity Management</h2>
        <form onSubmit={createCharity} className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            required
            value={charityDraft.name}
            onChange={(e) => setCharityDraft((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Charity name"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <input
            value={charityDraft.slug}
            onChange={(e) => setCharityDraft((prev) => ({ ...prev, slug: e.target.value }))}
            placeholder="Slug (optional)"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <input
            value={charityDraft.location}
            onChange={(e) => setCharityDraft((prev) => ({ ...prev, location: e.target.value }))}
            placeholder="Location"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <input
            value={charityDraft.websiteUrl}
            onChange={(e) => setCharityDraft((prev) => ({ ...prev, websiteUrl: e.target.value }))}
            placeholder="Website URL"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <input
            value={charityDraft.imageUrl}
            onChange={(e) => setCharityDraft((prev) => ({ ...prev, imageUrl: e.target.value }))}
            placeholder="Image URL"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <input
            value={charityDraft.description}
            onChange={(e) => setCharityDraft((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Short description"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={charityDraft.isFeatured}
              onChange={(e) => setCharityDraft((prev) => ({ ...prev, isFeatured: e.target.checked }))}
            />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={charityDraft.isActive}
              onChange={(e) => setCharityDraft((prev) => ({ ...prev, isActive: e.target.checked }))}
            />
            Active
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-(--ocean) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Create charity
          </button>
        </form>

        <ul className="mt-3 grid gap-2">
          {charities.map((charity) => (
            <li key={charity.id} className="rounded-xl bg-(--paper) p-3 text-sm">
              <p className="font-semibold text-slate-900">{charity.name}</p>
              <p className="text-xs text-slate-600">{charity.slug}</p>
              <p className="text-xs text-slate-600">
                Featured: {charity.is_featured ? "Yes" : "No"} | Active: {charity.is_active ? "Yes" : "No"}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleCharityFlag(charity.id, { isFeatured: !charity.is_featured })}
                  className="rounded-lg bg-(--gold) px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Toggle featured
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleCharityFlag(charity.id, { isActive: !charity.is_active })}
                  className="rounded-lg bg-(--ink) px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Toggle active
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Payout Queue</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={payoutSearch}
            onChange={(e) => setPayoutSearch(e.target.value)}
            placeholder="Search winner"
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          />
          <select
            value={payoutVerificationFilter}
            onChange={(e) => setPayoutVerificationFilter(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          >
            <option value="">All verification</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <select
            value={payoutStatusFilter}
            onChange={(e) => setPayoutStatusFilter(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm"
          >
            <option value="">All payout statuses</option>
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
          </select>
          <button
            type="button"
            onClick={loadPayoutQueue}
            className="rounded-xl bg-(--ink) px-3 py-2 text-sm font-semibold text-white"
          >
            Apply payout filters
          </button>
        </div>
        <ul className="mt-3 grid gap-2">
          {payoutQueue.length === 0 ? (
            <li className="text-sm text-slate-600">No payout records found.</li>
          ) : (
            payoutQueue.map((winner) => (
              <li key={winner.id} className="rounded-xl bg-(--paper) p-3 text-sm">
                <p className="font-semibold text-slate-900">
                  {winner.profiles?.full_name || "Subscriber"} - ${(winner.prize_cents / 100).toFixed(2)}
                </p>
                <p className="text-xs text-slate-600">
                  Tier {winner.match_tier} | Verification {winner.verification_status} | Payout {winner.payout_status}
                </p>
                <p className="text-xs text-slate-600">
                  Draw month: {winner.draws?.draw_month ? new Date(winner.draws.draw_month).toLocaleDateString() : "N/A"}
                </p>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Monthly Reporting & Audit</h2>
        <p className="mt-2 text-sm text-slate-600">Based on selected month in top controls.</p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-(--paper) p-3 text-sm">
            <p className="text-slate-600">Active subscribers</p>
            <p className="text-lg font-bold text-slate-900">{monthlyReport?.summary?.activeSubscribers ?? 0}</p>
          </div>
          <div className="rounded-xl bg-(--paper) p-3 text-sm">
            <p className="text-slate-600">Total pool</p>
            <p className="text-lg font-bold text-slate-900">${((monthlyReport?.summary?.totalPoolCents || 0) / 100).toFixed(2)}</p>
          </div>
          <div className="rounded-xl bg-(--paper) p-3 text-sm">
            <p className="text-slate-600">Rollover in / out</p>
            <p className="text-lg font-bold text-slate-900">
              ${((monthlyReport?.summary?.rolloverInCents || 0) / 100).toFixed(2)} / ${((monthlyReport?.summary?.rolloverOutCents || 0) / 100).toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl bg-(--paper) p-3 text-sm">
            <p className="text-slate-600">Independent donations</p>
            <p className="text-lg font-bold text-slate-900">
              ${((monthlyReport?.summary?.independentDonationTotalCents || 0) / 100).toFixed(2)}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl bg-(--paper) p-3 text-sm text-slate-700">
          <p>Draw status: {monthlyReport?.summary?.drawStatus || "not_created"}</p>
          <p>
            Tier split 5/4/3: ${((monthlyReport?.summary?.tier5Cents || 0) / 100).toFixed(2)} / ${((monthlyReport?.summary?.tier4Cents || 0) / 100).toFixed(2)} / ${((monthlyReport?.summary?.tier3Cents || 0) / 100).toFixed(2)}
          </p>
          <p>
            Winners: {monthlyReport?.summary?.winnerCount || 0} | Paid: {monthlyReport?.summary?.paidCount || 0} | Pending payout: {monthlyReport?.summary?.pendingPayoutCount || 0}
          </p>
          <p>Pending verification: {monthlyReport?.summary?.pendingVerificationCount || 0}</p>
        </div>

        <ul className="mt-3 grid gap-2">
          {(monthlyReport?.charityTotals || []).length === 0 ? (
            <li className="text-sm text-slate-600">No charity contributions in selected month.</li>
          ) : (
            monthlyReport.charityTotals.map((item) => (
              <li key={item.charityId} className="rounded-xl bg-(--paper) p-3 text-sm">
                <p className="font-semibold text-slate-900">{item.charityName}</p>
                <p className="text-xs text-slate-600">Donations: {item.count} | ${(item.amountCents / 100).toFixed(2)}</p>
              </li>
            ))
          )}
        </ul>
      </div>
    </section>
  );
}
