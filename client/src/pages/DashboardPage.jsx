import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";
import { assertSupabaseClient } from "../lib/supabase";

export default function DashboardPage() {
  const { session, user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [scores, setScores] = useState([]);
  const [charities, setCharities] = useState([]);
  const [drawSummary, setDrawSummary] = useState(null);
  const [selectedCharityId, setSelectedCharityId] = useState("");
  const [contributionPercent, setContributionPercent] = useState("10");
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [score, setScore] = useState("");
  const [playedAt, setPlayedAt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [subscriptionBusy, setSubscriptionBusy] = useState(false);
  const [proofFiles, setProofFiles] = useState({});
  const [proofBusyId, setProofBusyId] = useState("");

  useEffect(() => {
    const token = session?.access_token;

    if (!token) {
      return;
    }

    Promise.all([
      apiGet("/api/auth/me", token),
      apiGet("/api/subscriptions/me", token),
      apiGet("/api/scores", token),
      apiGet("/api/charities", token),
      apiGet("/api/charities/preference/me", token),
      apiGet("/api/draws/me", token),
    ])
      .then(
        ([profilePayload, subscriptionPayload, scorePayload, charitiesPayload, preferencePayload, drawsPayload]) => {
        setProfile(profilePayload.user);
        setSubscription(subscriptionPayload.subscription || null);
        setScores(scorePayload.items || []);
        setDrawSummary(drawsPayload || null);

        const charityItems = charitiesPayload.items || [];
        setCharities(charityItems);

        const preference = preferencePayload.preference;
        if (preference) {
          setSelectedCharityId(preference.charity_id || "");
          setContributionPercent(String(preference.contribution_percent ?? 10));
        } else if (charityItems.length > 0) {
          setSelectedCharityId(charityItems[0].id);
          setContributionPercent("10");
        }
        },
      )
      .catch((err) => setError(err.message));
  }, [session]);

  async function openBillingPortal() {
    if (!session?.access_token) {
      return;
    }

    setSubscriptionBusy(true);
    setError("");

    try {
      const payload = await apiPost("/api/subscriptions/portal-session", session.access_token, {});

      if (!payload.url) {
        throw new Error("Portal URL missing");
      }

      window.location.href = payload.url;
    } catch (err) {
      setError(err.message);
      setSubscriptionBusy(false);
    }
  }

  async function updateCancellation(action) {
    if (!session?.access_token) {
      return;
    }

    setSubscriptionBusy(true);
    setError("");

    try {
      await apiPost(`/api/subscriptions/${action}`, session.access_token, {});
      const refreshed = await apiGet("/api/subscriptions/me", session.access_token);
      setSubscription(refreshed.subscription || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubscriptionBusy(false);
    }
  }

  async function submitScore(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const payload = await apiPost("/api/scores", session.access_token, {
        score: Number(score),
        playedAt,
      });

      setScores(payload.items || []);
      setScore("");
      setPlayedAt("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCharityPreference(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setSavingPreference(true);
    setPreferenceMessage("");
    setError("");

    try {
      const payload = await apiPost("/api/charities/preference", session.access_token, {
        charityId: selectedCharityId,
        contributionPercent: Number(contributionPercent),
      });

      const updated = payload.preference;
      setSelectedCharityId(updated?.charity_id || selectedCharityId);
      setContributionPercent(String(updated?.contribution_percent ?? contributionPercent));
      setPreferenceMessage("Charity preference saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPreference(false);
    }
  }

  function sanitizeFileName(fileName) {
    return String(fileName || "proof")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 100);
  }

  async function uploadProof(winnerId) {
    if (!session?.access_token) {
      return;
    }

    const file = proofFiles[winnerId];
    const allowedMimeTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

    if (!file) {
      setError("Please select a proof file before upload");
      return;
    }

    if (!allowedMimeTypes.includes(file.type)) {
      setError("Allowed file types: PNG, JPG, WEBP, PDF");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be 5MB or less");
      return;
    }

    setProofBusyId(winnerId);
    setError("");

    try {
      const client = assertSupabaseClient();
      const safeName = sanitizeFileName(file.name);
      const objectPath = `${user.id}/${winnerId}/${Date.now()}-${safeName}`;

      const { error: uploadError } = await client.storage.from("winner-proofs").upload(objectPath, file, {
        upsert: false,
        contentType: file.type || undefined,
      });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const { data: publicData } = client.storage.from("winner-proofs").getPublicUrl(objectPath);
      const proofUrl = publicData?.publicUrl;

      if (!proofUrl) {
        throw new Error("Failed to resolve uploaded proof URL");
      }

      await apiPost(`/api/draws/winners/${winnerId}/proof`, session.access_token, { proofUrl });
      const refreshed = await apiGet("/api/draws/me", session.access_token);
      setDrawSummary(refreshed || null);
      setProofFiles((prev) => {
        const next = { ...prev };
        delete next[winnerId];
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setProofBusyId("");
    }
  }

  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-black text-(--ink)">Subscriber Dashboard</h1>
      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <p className="text-sm text-slate-500">Logged in as</p>
        <p className="mt-1 text-lg font-semibold text-slate-900">{user?.email}</p>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Subscription Status</h2>
        {subscription ? (
          <div className="mt-3 grid gap-2">
            <p className="text-sm text-slate-700">
              Plan: <span className="font-semibold uppercase">{subscription.plan_type}</span>
            </p>
            <p className="text-sm text-slate-700">
              Status: <span className="font-semibold uppercase">{subscription.status}</span>
            </p>
            <p className="text-sm text-slate-700">
              Renewal: {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleString() : "N/A"}
            </p>
            <p className="text-sm text-slate-700">
              Cancel at period end: {subscription.cancel_at_period_end ? "Yes" : "No"}
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openBillingPortal}
                disabled={subscriptionBusy}
                className="rounded-xl bg-(--ocean) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Manage billing
              </button>

              {!subscription.cancel_at_period_end ? (
                <button
                  type="button"
                  onClick={() => updateCancellation("cancel")}
                  disabled={subscriptionBusy}
                  className="rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Cancel at period end
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => updateCancellation("resume")}
                  disabled={subscriptionBusy}
                  className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Resume renewal
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No subscription synced yet. Complete checkout to activate.</p>
        )}
      </div>
      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <p className="text-sm text-slate-500">Backend Session Check</p>
        {error ? (
          <p className="mt-2 text-sm text-red-600">{error}</p>
        ) : (
          <pre className="mt-2 overflow-auto text-xs text-slate-700">{JSON.stringify(profile, null, 2)}</pre>
        )}
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Add Stableford Score</h2>
        <p className="mt-1 text-sm text-slate-600">The system keeps only your latest 5 scores.</p>

        <form onSubmit={submitScore} className="mt-4 grid gap-3 sm:grid-cols-3">
          <input
            type="number"
            min="1"
            max="45"
            required
            value={score}
            onChange={(e) => setScore(e.target.value)}
            placeholder="Score (1-45)"
            className="rounded-xl border border-black/10 px-3 py-2"
          />
          <input
            type="date"
            required
            value={playedAt}
            onChange={(e) => setPlayedAt(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-(--ink) px-3 py-2 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Saving..." : "Save score"}
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Latest Scores</h2>
        <ul className="mt-4 grid gap-2">
          {scores.length === 0 ? (
            <li className="text-sm text-slate-600">No scores yet.</li>
          ) : (
            scores.map((item) => (
              <li key={item.id} className="flex items-center justify-between rounded-xl bg-(--paper) px-4 py-2">
                <span className="font-semibold text-slate-900">{item.score} pts</span>
                <span className="text-sm text-slate-600">{new Date(item.playedAt).toLocaleDateString()}</span>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Draw Participation</h2>
        <p className="mt-1 text-sm text-slate-600">
          Draws entered: {drawSummary?.participation?.drawsEntered ?? 0}
        </p>
        <p className="text-sm text-slate-600">
          Upcoming draw:{" "}
          {drawSummary?.participation?.upcomingDraw?.draw_month
            ? new Date(drawSummary.participation.upcomingDraw.draw_month).toLocaleDateString()
            : "TBD"}
        </p>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Winnings Overview</h2>
        <p className="mt-1 text-sm text-slate-600">
          Total won: ${((drawSummary?.winnings?.totalWonCents || 0) / 100).toFixed(2)}
        </p>

        <ul className="mt-3 grid gap-3">
          {(drawSummary?.winnings?.items || []).length === 0 ? (
            <li className="text-sm text-slate-600">No winnings yet.</li>
          ) : (
            drawSummary.winnings.items.map((winner) => (
              <li key={winner.id} className="rounded-xl bg-(--paper) p-3">
                <p className="font-semibold text-slate-900">
                  Match {winner.match_tier} - ${(winner.prize_cents / 100).toFixed(2)}
                </p>
                <p className="text-xs text-slate-600">
                  Verification: {winner.verification_status} | Payout: {winner.payout_status}
                </p>

                {winner.proof_url ? (
                  <a href={winner.proof_url} target="_blank" rel="noreferrer" className="text-xs text-(--ocean)">
                    View uploaded proof
                  </a>
                ) : null}

                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.pdf"
                    onChange={(e) =>
                      setProofFiles((prev) => ({
                        ...prev,
                        [winner.id]: e.target.files?.[0] || null,
                      }))
                    }
                    className="min-w-70 flex-1 rounded-lg border border-black/10 px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-(--ocean) file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => uploadProof(winner.id)}
                    disabled={proofBusyId === winner.id || !proofFiles[winner.id]}
                    className="rounded-lg bg-(--ink) px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {proofBusyId === winner.id ? "Uploading..." : "Upload proof"}
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Charity Preference</h2>
        <p className="mt-1 text-sm text-slate-600">
          Select your charity and choose contribution percentage (minimum 10%).
        </p>

        <form onSubmit={saveCharityPreference} className="mt-4 grid gap-3 sm:grid-cols-3">
          <select
            value={selectedCharityId}
            onChange={(e) => setSelectedCharityId(e.target.value)}
            required
            className="rounded-xl border border-black/10 px-3 py-2"
          >
            {charities.length === 0 ? (
              <option value="">No charities found</option>
            ) : (
              charities.map((charity) => (
                <option key={charity.id} value={charity.id}>
                  {charity.name}
                </option>
              ))
            )}
          </select>

          <input
            type="number"
            min="10"
            max="100"
            step="0.01"
            value={contributionPercent}
            onChange={(e) => setContributionPercent(e.target.value)}
            required
            className="rounded-xl border border-black/10 px-3 py-2"
            placeholder="Contribution %"
          />

          <button
            type="submit"
            disabled={savingPreference || charities.length === 0}
            className="rounded-xl bg-(--ocean) px-3 py-2 font-semibold text-white disabled:opacity-50"
          >
            {savingPreference ? "Saving..." : "Save preference"}
          </button>
        </form>

        {preferenceMessage ? <p className="mt-2 text-sm text-emerald-700">{preferenceMessage}</p> : null}
      </div>
    </section>
  );
}
