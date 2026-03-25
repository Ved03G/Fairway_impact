import { useState } from "react";

function tierLabel(subscription) {
  const plan = subscription?.plan_type || "base";
  if (plan === "yearly") {
    return "legacy";
  }
  if (subscription?.status === "active") {
    return "pro";
  }
  return "base";
}

function statusLabel(subscription) {
  const status = subscription?.status || "none";
  if (status === "active" || status === "trialing") {
    return "active";
  }
  if (status === "past_due" || status === "canceled" || status === "unpaid") {
    return "lapsed";
  }
  return "none";
}

export default function UsersSection({
  subscribers,
  search,
  onSearchChange,
  roleFilter,
  onRoleFilterChange,
  statusFilter,
  onStatusFilterChange,
  onApplyFilters,
  busy,
  onRoleUpdate,
  onProfileUpdate,
  onManageSubscription,
  onLoadScores,
  onUpdateScore,
  onDeleteScore,
}) {
  const [scoreUser, setScoreUser] = useState(null);
  const [scores, setScores] = useState([]);
  const [scoreBusy, setScoreBusy] = useState(false);
  const [scoreError, setScoreError] = useState("");

  async function openScores(user) {
    setScoreUser(user);
    setScoreBusy(true);
    setScoreError("");

    try {
      const items = await onLoadScores(user.id);
      setScores(items || []);
    } catch (err) {
      setScoreError(err.message || "Failed to load scores");
      setScores([]);
    } finally {
      setScoreBusy(false);
    }
  }

  async function editScore(scoreId, nextScore, nextPlayedAt) {
    if (!scoreUser) {
      return;
    }

    setScoreBusy(true);
    setScoreError("");

    try {
      const items = await onUpdateScore(scoreUser.id, scoreId, {
        score: Number(nextScore),
        playedAt: `${nextPlayedAt}T00:00:00.000Z`,
      });
      setScores(items || []);
    } catch (err) {
      setScoreError(err.message || "Failed to update score");
    } finally {
      setScoreBusy(false);
    }
  }

  async function removeScore(scoreId) {
    if (!scoreUser) {
      return;
    }

    const confirmed = window.confirm("Delete this score for the selected subscriber?");
    if (!confirmed) {
      return;
    }

    setScoreBusy(true);
    setScoreError("");

    try {
      const items = await onDeleteScore(scoreUser.id, scoreId);
      setScores(items || []);
    } catch (err) {
      setScoreError(err.message || "Failed to delete score");
    } finally {
      setScoreBusy(false);
    }
  }

  return (
    <>
      <section className="mb-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-headline text-5xl font-extrabold tracking-tight text-on-surface">User Management</h1>
            <p className="mt-2 max-w-xl text-lg text-on-surface-variant">
              Oversee your philanthropic community, manage subscriptions, and monitor collective impact.
            </p>
          </div>
          <button type="button" className="gradient-primary rounded-xl px-8 py-3 text-sm font-bold text-white shadow-lg">
            Invite New Member
          </button>
        </div>
      </section>

      <section className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-on-surface-variant">Total Subscribers</p>
          <p className="mt-2 font-headline text-4xl font-black">{subscribers.length.toLocaleString()}</p>
          <p className="mt-2 text-xs font-bold text-primary">Live from dataset</p>
        </div>
        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-on-surface-variant">Admin Users</p>
          <p className="mt-2 font-headline text-4xl font-black">{subscribers.filter((item) => item.role === "admin").length}</p>
          <p className="mt-2 text-xs font-bold text-tertiary">Role controlled</p>
        </div>
        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-on-surface-variant">Active Members</p>
          <p className="mt-2 font-headline text-4xl font-black">{subscribers.filter((item) => statusLabel(item.subscription) === "active").length}</p>
          <p className="mt-2 text-xs text-on-surface-variant">Subscription status tracked</p>
        </div>
        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-on-surface-variant">Retention</p>
          <p className="mt-2 font-headline text-4xl font-black">
            {subscribers.length === 0
              ? "0%"
              : `${Math.round((subscribers.filter((item) => statusLabel(item.subscription) === "active").length / subscribers.length) * 100)}%`}
          </p>
          <p className="mt-2 text-xs font-bold text-primary">Highest in Q3</p>
        </div>
      </section>

      <section className="mb-6 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
          <input
            className="w-full rounded-xl bg-surface-container-low py-4 pl-12 pr-4"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by name or user id"
            type="text"
          />
        </div>

        <div className="flex gap-3">
          <select value={roleFilter} onChange={(event) => onRoleFilterChange(event.target.value)} className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-bold text-on-surface-variant">
            <option value="">Role</option>
            <option value="subscriber">Subscriber</option>
            <option value="admin">Admin</option>
          </select>
          <select value={statusFilter} onChange={(event) => onStatusFilterChange(event.target.value)} className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-bold text-on-surface-variant">
            <option value="">Subscription</option>
            <option value="active">Active</option>
            <option value="trialing">Trialing</option>
            <option value="past_due">Past due</option>
            <option value="canceled">Canceled</option>
            <option value="unpaid">Unpaid</option>
            <option value="none">None</option>
          </select>
          <button type="button" onClick={onApplyFilters} disabled={busy} className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-bold text-on-surface-variant">
            Apply
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-outline-variant/10 bg-surface-container-lowest shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-surface-container-low">
                <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Subscriber Name</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Role</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Tier</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Subscription</th>
                <th className="px-4 py-4 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Status</th>
                <th className="px-6 py-4 text-right text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {subscribers.length === 0 ? (
                <tr>
                  <td className="px-6 py-5 text-sm text-on-surface-variant" colSpan={6}>No subscribers found for current filters.</td>
                </tr>
              ) : (
                subscribers.map((item) => {
                  const tier = tierLabel(item.subscription);
                  const status = statusLabel(item.subscription);
                  const hasStripeSubscription = Boolean(item.subscription?.status && item.subscription.status !== "none");
                  const cancelAtPeriodEnd = Boolean(item.subscription?.cancel_at_period_end);

                  return (
                    <tr key={item.id} className="hover:bg-surface-container-low/40">
                      <td className="px-6 py-5">
                        <p className="font-headline text-base font-bold">{item.full_name || "Unnamed member"}</p>
                        <p className="text-xs text-on-surface-variant">{item.id.slice(0, 8)}...</p>
                      </td>
                      <td className="px-4 py-5 text-sm font-semibold">{item.role}</td>
                      <td className="px-4 py-5">
                        <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest ${tier === "pro" ? "bg-primary/10 text-primary" : tier === "legacy" ? "bg-surface-container-high text-on-surface" : "bg-secondary-container text-on-secondary-container"}`}>
                          {tier}
                        </span>
                      </td>
                      <td className="px-4 py-5 text-sm">{item.subscription?.status || "none"}</td>
                      <td className="px-4 py-5">
                        <div className="flex items-center gap-2">
                          <div className={`h-2 w-2 rounded-full ${status === "active" ? "bg-emerald-500" : status === "lapsed" ? "bg-error" : "bg-outline"}`} />
                          <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">{status}</span>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          <button type="button" onClick={() => onRoleUpdate(item.id, "subscriber")} disabled={busy} className="rounded-lg bg-surface-container-low px-3 py-2 text-[10px] font-bold uppercase">Set Subscriber</button>
                          <button type="button" onClick={() => onRoleUpdate(item.id, "admin")} disabled={busy} className="rounded-lg bg-primary px-3 py-2 text-[10px] font-bold uppercase text-white">Set Admin</button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextName = window.prompt("Update full name", item.full_name || "");

                              if (nextName === null) {
                                return;
                              }

                              onProfileUpdate(item.id, { fullName: nextName });
                            }}
                            disabled={busy}
                            className="rounded-lg bg-surface-container-low px-3 py-2 text-[10px] font-bold uppercase"
                          >
                            Edit Profile
                          </button>
                          {cancelAtPeriodEnd ? (
                            <button
                              type="button"
                              onClick={() => onManageSubscription(item.id, "resume")}
                              disabled={busy || !hasStripeSubscription}
                              className="rounded-lg bg-emerald-700 px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                            >
                              Resume Renewal
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onManageSubscription(item.id, "cancel")}
                              disabled={busy || !hasStripeSubscription}
                              className="rounded-lg bg-error px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                            >
                              Cancel Renewal
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onManageSubscription(item.id, "switch-plan", "monthly")}
                            disabled={busy || !hasStripeSubscription || item.subscription?.plan_type === "monthly"}
                            className="rounded-lg bg-surface-container-low px-3 py-2 text-[10px] font-bold uppercase disabled:opacity-50"
                          >
                            Set Monthly
                          </button>
                          <button
                            type="button"
                            onClick={() => onManageSubscription(item.id, "switch-plan", "yearly")}
                            disabled={busy || !hasStripeSubscription || item.subscription?.plan_type === "yearly"}
                            className="rounded-lg bg-surface-container-low px-3 py-2 text-[10px] font-bold uppercase disabled:opacity-50"
                          >
                            Set Yearly
                          </button>
                          <button
                            type="button"
                            onClick={() => openScores(item)}
                            disabled={busy}
                            className="rounded-lg bg-tertiary px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                          >
                            Edit Scores
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-outline-variant/10 bg-surface-container-low/30 px-6 py-4">
          <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Showing {subscribers.length} subscribers</p>
          <div className="text-xs font-bold text-primary">Dataset linked</div>
        </div>
      </section>

      {scoreUser ? (
        <section className="mt-8 rounded-2xl border border-outline-variant/10 bg-surface-container-lowest p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-headline text-2xl font-bold">Edit Golf Scores</h2>
              <p className="text-sm text-on-surface-variant">Managing scores for {scoreUser.full_name || scoreUser.id}</p>
            </div>
            <button type="button" onClick={() => setScoreUser(null)} className="rounded-lg bg-surface-container-low px-3 py-2 text-xs font-bold uppercase">Close</button>
          </div>

          {scoreError ? <p className="mb-4 text-sm font-semibold text-red-700">{scoreError}</p> : null}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-surface-container-low">
                  <th className="px-4 py-3 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Score</th>
                  <th className="px-4 py-3 text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Played At</th>
                  <th className="px-4 py-3 text-right text-xs font-extrabold uppercase tracking-[0.15em] text-on-surface-variant">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/10">
                {scoreBusy ? (
                  <tr>
                    <td className="px-4 py-4 text-sm text-on-surface-variant" colSpan={3}>Loading scores...</td>
                  </tr>
                ) : scores.length === 0 ? (
                  <tr>
                    <td className="px-4 py-4 text-sm text-on-surface-variant" colSpan={3}>No scores found for this subscriber.</td>
                  </tr>
                ) : (
                  scores.map((row) => (
                    <ScoreRow key={row.id} row={row} busy={scoreBusy} onSave={editScore} onDelete={removeScore} />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}

function ScoreRow({ row, busy, onSave, onDelete }) {
  const [score, setScore] = useState(String(row.score || ""));
  const [playedAt, setPlayedAt] = useState(new Date(row.played_at).toISOString().slice(0, 10));

  return (
    <tr>
      <td className="px-4 py-3">
        <input
          type="number"
          min="1"
          max="45"
          value={score}
          onChange={(event) => setScore(event.target.value)}
          className="w-24 rounded-lg bg-surface-container-low px-3 py-2 text-sm"
        />
      </td>
      <td className="px-4 py-3">
        <input
          type="date"
          value={playedAt}
          onChange={(event) => setPlayedAt(event.target.value)}
          className="rounded-lg bg-surface-container-low px-3 py-2 text-sm"
          max={new Date().toISOString().slice(0, 10)}
        />
      </td>
      <td className="px-4 py-3 text-right">
        <div className="inline-flex gap-2">
          <button type="button" disabled={busy} onClick={() => onSave(row.id, score, playedAt)} className="rounded-lg bg-primary px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50">
            Save
          </button>
          <button type="button" disabled={busy} onClick={() => onDelete(row.id)} className="rounded-lg bg-error px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50">
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
}
