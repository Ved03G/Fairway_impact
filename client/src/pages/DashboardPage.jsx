import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import UserTopNav from "../components/UserTopNav";
import { useAuth } from "../context/AuthContext";
import { apiDelete, apiGet, apiPatch, apiPost } from "../lib/api";
import { formatInr, formatInrFromCents } from "../lib/currency";
import { assertSupabaseClient } from "../lib/supabase";

function hasActiveSubscriptionAccess(subscription) {
  if (!subscription) {
    return false;
  }

  const status = String(subscription.status || "").toLowerCase();
  const isEligibleStatus = status === "active" || status === "trialing";
  if (!isEligibleStatus) {
    return false;
  }

  if (!subscription.current_period_end) {
    return true;
  }

  const end = new Date(subscription.current_period_end);
  if (Number.isNaN(end.getTime())) {
    return isEligibleStatus;
  }

  return end.getTime() > Date.now();
}

function normalizeSubscriptionSource(subscription) {
  const raw = String(subscription?.source || "").toLowerCase();

  if (raw === "seed" || raw === "stripe") {
    return raw;
  }

  if (subscription?.stripe_subscription_id || subscription?.stripe_customer_id) {
    return "stripe";
  }

  return "seed";
}

export default function DashboardPage() {
  const { session, user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [scores, setScores] = useState([]);
  const [charities, setCharities] = useState([]);
  const [drawSummary, setDrawSummary] = useState(null);
  const [donationSummary, setDonationSummary] = useState({
    totalCents: 0,
    monthCents: 0,
    threeMonthCents: 0,
    donationCount: 0,
  });
  const [selectedCharityId, setSelectedCharityId] = useState("");
  const [contributionPercent, setContributionPercent] = useState("10");
  const [currentContributionPercent, setCurrentContributionPercent] = useState("10");
  const [nextContributionPercent, setNextContributionPercent] = useState("10");
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [preferenceAlert, setPreferenceAlert] = useState("");
  const [fallbackCharity, setFallbackCharity] = useState(null);
  const [score, setScore] = useState("");
  const [playedAt, setPlayedAt] = useState("");
  const [error, setError] = useState("");
  const [scoreMessage, setScoreMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [subscriptionBusy, setSubscriptionBusy] = useState(false);
  const [proofFiles, setProofFiles] = useState({});
  const [proofBusyId, setProofBusyId] = useState("");
  const [showAllocationEditor, setShowAllocationEditor] = useState(false);
  const [editingScoreId, setEditingScoreId] = useState("");
  const [editScoreValue, setEditScoreValue] = useState("");
  const [editPlayedAt, setEditPlayedAt] = useState("");
  const [scoreActionBusyId, setScoreActionBusyId] = useState("");
  const todayDate = new Date().toISOString().slice(0, 10);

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
      apiGet("/api/charities/donations/me/summary", token),
    ])
      .then(
        ([profilePayload, subscriptionPayload, scorePayload, charitiesPayload, preferencePayload, drawsPayload, donationSummaryPayload]) => {
        setProfile(profilePayload.user);
        setSubscription(subscriptionPayload.subscription || null);
        setScores(scorePayload.items || []);
        setDrawSummary(drawsPayload || null);
        setDonationSummary(donationSummaryPayload?.summary || {
          totalCents: 0,
          monthCents: 0,
          threeMonthCents: 0,
          donationCount: 0,
        });

        const charityItems = charitiesPayload.items || [];
        setCharities(charityItems);

        const preference = preferencePayload.preference;
        if (preference) {
          setSelectedCharityId(preference.charity_id || "");
          setCurrentContributionPercent(String(preference.current_contribution_percent ?? preference.contribution_percent ?? 10));
          setNextContributionPercent(String(preference.next_contribution_percent ?? preference.contribution_percent ?? 10));
          setContributionPercent(String(preference.next_contribution_percent ?? preference.contribution_percent ?? 10));
          setFallbackCharity(preference.fallback_charity || null);
          if (preference.selected_charity_active === false) {
            const fallbackName = preference.fallback_charity?.name ? ` Temporary allocation is routed to ${preference.fallback_charity.name}.` : "";
            setPreferenceAlert(`Your selected charity is currently inactive.${fallbackName} Please select a new active charity.`);
          } else {
            setPreferenceAlert("");
          }
          window.localStorage.removeItem("pendingCharityPreference");
        } else if (charityItems.length > 0) {
          const pendingRaw = window.localStorage.getItem("pendingCharityPreference");

          if (pendingRaw) {
            try {
              const pending = JSON.parse(pendingRaw);
              const pendingCharityId = String(pending?.charityId || "");
              const pendingPercent = Number(pending?.contributionPercent || 10);

              if (pendingCharityId && Number.isFinite(pendingPercent) && pendingPercent >= 10 && pendingPercent <= 100) {
                return apiPost("/api/charities/preference", token, {
                  charityId: pendingCharityId,
                  contributionPercent: pendingPercent,
                }).then((savePayload) => {
                  const saved = savePayload.preference;
                  setSelectedCharityId(saved?.charity_id || pendingCharityId);
                  setCurrentContributionPercent(String(saved?.current_contribution_percent ?? saved?.contribution_percent ?? pendingPercent));
                  setNextContributionPercent(String(saved?.next_contribution_percent ?? saved?.contribution_percent ?? pendingPercent));
                  setContributionPercent(String(saved?.next_contribution_percent ?? saved?.contribution_percent ?? pendingPercent));
                  setFallbackCharity(saved?.fallback_charity || null);
                  window.localStorage.removeItem("pendingCharityPreference");
                });
              }
            } catch {
              window.localStorage.removeItem("pendingCharityPreference");
            }
          }

          setSelectedCharityId(charityItems[0].id);
          setCurrentContributionPercent("10");
          setNextContributionPercent("10");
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

  async function startStripeCheckout(planType) {
    if (!session?.access_token) {
      return;
    }

    setSubscriptionBusy(true);
    setError("");

    try {
      const payload = await apiPost("/api/stripe/checkout-session", session.access_token, {
        planType,
      });

      if (!payload.checkoutUrl) {
        throw new Error("Checkout URL missing");
      }

      window.location.href = payload.checkoutUrl;
    } catch (err) {
      setError(err.message);
      setSubscriptionBusy(false);
    }
  }

  async function submitScore(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    if (!hasActiveSubscriptionAccess(subscription)) {
      setError("Active subscription required to record scores");
      return;
    }

    setBusy(true);
    setError("");
    setScoreMessage("");

    try {
      const payload = await apiPost("/api/scores", session.access_token, {
        score: Number(score),
        playedAt,
      });

      setScores(payload.items || []);
      setScore("");
      setPlayedAt("");
      setScoreMessage("Score added");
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
      setCurrentContributionPercent(String(updated?.current_contribution_percent ?? updated?.contribution_percent ?? contributionPercent));
      setNextContributionPercent(String(updated?.next_contribution_percent ?? updated?.contribution_percent ?? contributionPercent));
      setContributionPercent(String(updated?.next_contribution_percent ?? updated?.contribution_percent ?? contributionPercent));
      setFallbackCharity(updated?.fallback_charity || null);
      if (updated?.selected_charity_active === false) {
        const fallbackName = updated?.fallback_charity?.name ? ` Temporary allocation is routed to ${updated.fallback_charity.name}.` : "";
        setPreferenceAlert(`Your selected charity is currently inactive.${fallbackName} Please select a new active charity.`);
      } else {
        setPreferenceAlert("");
      }
      setPreferenceMessage(payload.message || "Charity preference saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPreference(false);
    }
  }

  function startScoreEdit(item) {
    setEditingScoreId(item.id);
    setEditScoreValue(String(item.score || ""));
    setEditPlayedAt(String(item.playedAt || "").slice(0, 10));
    setError("");
    setScoreMessage("");
  }

  function cancelScoreEdit() {
    setEditingScoreId("");
    setEditScoreValue("");
    setEditPlayedAt("");
  }

  async function updateScore(scoreId) {
    if (!session?.access_token) {
      return;
    }

    if (!hasActiveSubscriptionAccess(subscription)) {
      setError("Active subscription required to edit scores");
      return;
    }

    setScoreActionBusyId(scoreId);
    setError("");
    setScoreMessage("");

    try {
      const payload = await apiPatch(`/api/scores/${scoreId}`, session.access_token, {
        score: Number(editScoreValue),
        playedAt: editPlayedAt,
      });

      setScores(payload.items || []);
      cancelScoreEdit();
      setScoreMessage("Score updated");
    } catch (err) {
      setError(err.message);
    } finally {
      setScoreActionBusyId("");
    }
  }

  async function deleteScore(scoreId) {
    if (!session?.access_token) {
      return;
    }

    if (!hasActiveSubscriptionAccess(subscription)) {
      setError("Active subscription required to delete scores");
      return;
    }

    const confirmed = window.confirm("Delete this score entry? This action cannot be undone.");
    if (!confirmed) {
      return;
    }

    setScoreActionBusyId(scoreId);
    setError("");
    setScoreMessage("");

    try {
      const payload = await apiDelete(`/api/scores/${scoreId}`, session.access_token);
      setScores(payload.items || []);

      if (editingScoreId === scoreId) {
        cancelScoreEdit();
      }
      setScoreMessage("Score deleted");
    } catch (err) {
      setError(err.message);
    } finally {
      setScoreActionBusyId("");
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

      await apiPost(`/api/draws/winners/${winnerId}/proof`, session.access_token, { proofPath: objectPath });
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

  const displayName =
    profile?.metadata?.full_name
    || user?.user_metadata?.full_name
    || user?.email?.split("@")[0]
    || "Member";

  const currentCharity = charities.find((item) => item.id === selectedCharityId) || fallbackCharity || charities[0] || null;
  const hasActiveSubscription = hasActiveSubscriptionAccess(subscription);
  const subscriptionStatus = String(subscription?.status || "inactive").toLowerCase();
  const currentNormalizedContribution = Math.min(100, Math.max(10, Number(currentContributionPercent || contributionPercent || 10)));
  const nextCycleContribution = Math.min(100, Math.max(10, Number(nextContributionPercent || contributionPercent || 10)));
  const scoreTotal = scores.reduce((sum, item) => sum + Number(item.score || 0), 0);
  const estimatedImpact = ((Number(subscription?.amount_cents || 0) / 100) * currentNormalizedContribution) / 100 * Math.max(1, scoreTotal / 10);
  const totalWon = Number(drawSummary?.winnings?.totalWonCents || 0) / 100;
  const monthlyCharityContribution = ((Number(subscription?.amount_cents || 0) / 100) * currentNormalizedContribution) / 100;
  const nextBillingDateLabel = subscription?.current_period_end
    ? (() => {
      const date = new Date(subscription.current_period_end);
      if (Number.isNaN(date.getTime())) {
        return "";
      }
      return date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
    })()
    : "";
  const impactDisplayValue = estimatedImpact + totalWon;
  const recentWinners = (drawSummary?.winnings?.items || []).slice(0, 2);
  const latestOutcomeMessage = drawSummary?.latestOutcome?.message || "";
  const latestWinner = recentWinners[0] || null;
  const participationEntries = Number(drawSummary?.participation?.drawsEntered || 0);
  const isEnteredInDraw = participationEntries > 0;
  const drawStatusLabel = hasActiveSubscription
    ? (isEnteredInDraw ? "Entered" : "Awaiting Entry")
    : "Not eligible (Subscribe to join)";
  const nextDrawLabel = drawSummary?.participation?.upcomingDraw?.draw_month
    ? new Date(drawSummary.participation.upcomingDraw.draw_month).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "TBD";
  const latestPublishedNumbers = Array.isArray(drawSummary?.latestPublished?.drawn_numbers)
    ? drawSummary.latestPublished.drawn_numbers
    : [];
  const subscriptionSource = normalizeSubscriptionSource(subscription);
  const isDemoSubscription = subscriptionSource === "seed";
  const latestPublishedEntry = (drawSummary?.entries || []).find((entry) => entry?.draws?.status === "published");
  const latestPublishedMatchCount = Number(latestPublishedEntry?.matched_count || 0);

  function verificationLabel(status) {
    if (status === "approved") {
      return "Approved";
    }

    if (status === "rejected") {
      return "Rejected";
    }

    return "Under Review";
  }

  function payoutLabel(status) {
    if (status === "paid") {
      return "Paid";
    }

    return "Payment Pending";
  }

  const drawCards = [
    {
      title: "The Invitational",
      value: formatInr(totalWon, { maximumFractionDigits: 2 }),
      status: isEnteredInDraw ? "Registered" : "Ready to Enter",
      icon: "confirmation_number",
      tone: "text-primary",
    },
    {
      title: "The Open Draw",
      value: nextDrawLabel,
      status: drawStatusLabel,
      icon: "calendar_month",
      tone: "text-on-surface-variant",
    },
    {
      title: "Impact Masters",
      value: formatInrFromCents(Number(drawSummary?.latestPrizePool?.subscription_pool_cents || 0), { maximumFractionDigits: 0 }),
      status: "Monthly Prize Pool",
      icon: "emoji_events",
      tone: "text-tertiary",
    },
    {
      title: "Jackpot (5 Match)",
      value: formatInrFromCents(
        Number(drawSummary?.latestPrizePool?.tier_5_cents || 0)
          + Number(drawSummary?.latestPrizePool?.rollover_in_cents || 0),
        { maximumFractionDigits: 0 },
      ),
      status: Number(drawSummary?.latestPrizePool?.rollover_in_cents || 0) > 0 ? "Rollover Included" : "Base Jackpot",
      icon: "workspace_premium",
      tone: "text-primary",
    },
  ];

  return (
    <>
      <UserTopNav active="dashboard" />

      <main className="mx-auto max-w-400 space-y-16 px-6 pb-20 pt-32" id="dashboard-top">
        <header className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="space-y-2">
            <h1 className="font-headline text-5xl font-black tracking-tight text-on-surface">Welcome back, {displayName}.</h1>
            <p className="max-w-xl text-lg text-on-surface-variant">
              Your current impact is fueling verified charity initiatives. Here is your curator overview.
            </p>
            <p className="text-xs text-on-surface-variant">Signed in as {user?.email}</p>
          </div>

          <div className="rounded-xl bg-surface-container-low px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-tertiary" style={{ fontVariationSettings: '"FILL" 1' }}>
                volunteer_activism
              </span>
              <div>
                <p className="font-label text-xs font-bold uppercase tracking-widest text-on-surface-variant">Total Impact</p>
                <p className="font-headline text-2xl font-bold text-on-surface">{formatInr(impactDisplayValue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </div>
        </header>

        {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
        {scoreMessage ? <p className="text-sm font-semibold text-emerald-700">{scoreMessage}</p> : null}
        {preferenceMessage ? <p className="text-sm font-semibold text-emerald-700">{preferenceMessage}</p> : null}
        {preferenceAlert ? <p className="text-sm font-semibold text-amber-700">{preferenceAlert}</p> : null}

        {!hasActiveSubscription ? (
          <div className="rounded-xl border border-[rgba(186,26,26,0.3)] bg-[rgba(186,26,26,0.08)] px-4 py-4 text-sm text-red-800">
            <p className="font-semibold">
              Subscription {subscriptionStatus}. Renew or reactivate to submit and edit scores.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {isDemoSubscription ? (
                <button
                  type="button"
                  onClick={() => startStripeCheckout(subscription?.plan_type === "yearly" ? "yearly" : "monthly")}
                  disabled={subscriptionBusy}
                  className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold uppercase tracking-widest text-white hover:bg-red-800 disabled:opacity-50"
                >
                  Upgrade to Real Subscription
                </button>
              ) : (
                <>
                  <Link
                    to="/#subscriptions"
                    className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold uppercase tracking-widest text-white hover:bg-red-800"
                  >
                    Renew Now
                  </Link>
                  <button
                    type="button"
                    onClick={openBillingPortal}
                    disabled={subscriptionBusy || !subscription?.stripe_customer_id}
                    className="rounded-lg bg-white px-3 py-2 text-xs font-bold uppercase tracking-widest text-red-800 disabled:opacity-50"
                  >
                    Manage Billing
                  </button>
                </>
              )}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="group flex flex-col justify-between rounded-xl bg-surface-container-lowest p-8 transition-all duration-300 hover:shadow-2xl hover:shadow-black/5 md:col-span-4">
            <div className="space-y-6">
              <div className="flex items-start justify-between">
                <span className="rounded-full bg-[rgba(0,62,199,0.1)] px-3 py-1 font-label text-[10px] font-black uppercase tracking-widest text-primary">
                  {subscription?.status === "active" ? "Active Member" : "Member"}
                </span>
                <span className="material-symbols-outlined text-[rgba(67,70,86,0.4)]">verified_user</span>
              </div>

              <div className="space-y-1">
                <h3 className="font-headline text-3xl font-bold tracking-tight">
                  {subscription?.plan_type === "yearly" ? "Impact Yearly" : "Impact Monthly"}
                  {isDemoSubscription && subscription ? " (Demo)" : ""}
                </h3>
                <p className="font-medium text-on-surface-variant">
                  {subscription?.current_period_end
                    ? `Renews on ${new Date(subscription.current_period_end).toLocaleDateString()}`
                    : "Complete checkout to activate membership"}
                </p>
                <p className={`text-xs font-bold uppercase tracking-widest ${hasActiveSubscription ? "text-emerald-700" : "text-red-700"}`}>
                  Status: {hasActiveSubscription ? "Active" : "Inactive"}
                </p>
              </div>
            </div>

            <div className="mt-10 space-y-3 pt-6">
              {isDemoSubscription ? (
                <>
                  <button
                    type="button"
                    onClick={() => startStripeCheckout(subscription?.plan_type === "yearly" ? "yearly" : "monthly")}
                    disabled={subscriptionBusy}
                    className="flex w-full items-center justify-between rounded-xl bg-surface-container-low px-4 py-3 text-sm font-bold text-primary transition-transform hover:translate-x-1 disabled:opacity-50"
                  >
                    Upgrade to Real Subscription
                    <span className="material-symbols-outlined text-sm">arrow_forward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCancellation("cancel")}
                    disabled={subscriptionBusy || !subscription}
                    className="w-full rounded-xl bg-[rgba(186,26,26,0.92)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[rgba(186,26,26,1)] disabled:opacity-50"
                  >
                    Cancel (Demo)
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={openBillingPortal}
                    disabled={subscriptionBusy || !subscription?.stripe_customer_id}
                    className="flex w-full items-center justify-between rounded-xl bg-surface-container-low px-4 py-3 text-sm font-bold text-primary transition-transform hover:translate-x-1 disabled:opacity-50"
                  >
                    Manage Subscription
                    <span className="material-symbols-outlined text-sm">arrow_forward</span>
                  </button>

                  {subscription?.cancel_at_period_end ? (
                    <button
                      type="button"
                      onClick={() => updateCancellation("resume")}
                      disabled={subscriptionBusy}
                      className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      Resume Renewal
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateCancellation("cancel")}
                      disabled={subscriptionBusy || !subscription?.stripe_subscription_id}
                      className="w-full rounded-xl bg-[rgba(186,26,26,0.92)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[rgba(186,26,26,1)] disabled:opacity-50"
                    >
                      Cancel at Period End
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="group relative overflow-hidden rounded-xl bg-surface-container-high p-8 md:col-span-8">
            <div className="relative z-10 flex h-full flex-col justify-between gap-8 md:flex-row md:items-end">
              <div className="max-w-xs space-y-2">
                <h2 className="font-headline text-3xl font-extrabold tracking-tight">Record Score</h2>
                <p className="text-sm text-on-surface-variant">Every point contributed adds to your global impact multiplier.</p>
              </div>

              <form onSubmit={submitScore} className="flex w-full flex-1 flex-col gap-4 md:flex-row md:items-end">
                <div className="flex-1 space-y-2">
                  <label className="ml-1 font-label text-[10px] font-black uppercase tracking-wider text-on-surface-variant">Stableford Score</label>
                  <input
                    type="number"
                    min="1"
                    max="45"
                    required
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                    disabled={!hasActiveSubscription}
                    className="h-16 w-full rounded-xl bg-surface-container-lowest px-6 text-2xl font-bold focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <label className="ml-1 font-label text-[10px] font-black uppercase tracking-wider text-on-surface-variant">Play Date</label>
                  <input
                    type="date"
                    required
                    value={playedAt}
                    onChange={(e) => setPlayedAt(e.target.value)}
                    disabled={!hasActiveSubscription}
                    max={todayDate}
                    className="h-16 w-full rounded-xl bg-surface-container-lowest px-6 text-sm font-bold focus:ring-2 focus:ring-primary"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !hasActiveSubscription}
                  className="gradient-primary h-16 rounded-xl px-8 font-headline text-lg font-bold text-white shadow-lg shadow-[rgba(0,62,199,0.2)] transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
                >
                  {!hasActiveSubscription ? "Subscription Required" : busy ? "Saving..." : "Submit"}
                </button>
              </form>
            </div>
            <div className="pointer-events-none absolute -bottom-20 -right-20 opacity-5 transition-transform duration-700 group-hover:scale-110">
              <span className="material-symbols-outlined text-[220px]" style={{ fontVariationSettings: '"wght" 700' }}>sports_golf</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          <div className="space-y-8 md:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-2xl font-bold tracking-tight">Recent Rounds</h2>
              <button type="button" className="font-label text-xs font-bold uppercase tracking-widest text-primary hover:underline">
                Full History
              </button>
            </div>

            <div className="space-y-4">
              {scores.length === 0 ? (
                <div className="rounded-xl bg-surface-container-lowest p-6 text-sm text-on-surface-variant">No rounds recorded yet.</div>
              ) : (
                scores.map((item, index) => (
                  <div key={item.id} className="flex items-center justify-between rounded-xl bg-surface-container-lowest p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5">
                    <div className="flex items-center gap-6">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-full ${index === 0 ? "bg-[rgba(0,62,199,0.08)]" : "bg-surface-container-low"}`}>
                        <span className={`material-symbols-outlined ${index === 0 ? "text-primary" : "text-on-surface-variant"}`}>calendar_today</span>
                      </div>
                      <div>
                        <p className="font-headline font-bold">Round #{scores.length - index}</p>
                        <p className="text-xs font-medium text-on-surface-variant">
                          {new Date(item.playedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    {editingScoreId === item.id ? (
                      <div className="flex flex-col items-end gap-2 text-right">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="1"
                            max="45"
                            value={editScoreValue}
                            onChange={(event) => setEditScoreValue(event.target.value)}
                            className="h-10 w-24 rounded-lg bg-surface-container-low px-3 text-right text-sm font-bold"
                          />
                          <input
                            type="date"
                            value={editPlayedAt}
                            onChange={(event) => setEditPlayedAt(event.target.value)}
                            max={todayDate}
                            className="h-10 rounded-lg bg-surface-container-low px-3 text-xs font-semibold"
                          />
                        </div>
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => updateScore(item.id)}
                            disabled={scoreActionBusyId === item.id || !hasActiveSubscription}
                            className="rounded-md bg-primary px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelScoreEdit}
                            disabled={scoreActionBusyId === item.id}
                            className="rounded-md bg-surface-container-low px-3 py-2 text-[10px] font-bold uppercase"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-right">
                        <p className="font-headline text-2xl font-black text-on-surface">{item.score}</p>
                        <p className={`font-label text-[10px] font-bold uppercase tracking-widest ${Number(item.score) >= 40 ? "text-tertiary" : "text-[rgba(67,70,86,0.45)]"}`}>
                          {Number(item.score) >= 40 ? "High Impact" : "Standard"}
                        </p>
                        <div className="mt-2 inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => startScoreEdit(item)}
                            disabled={Boolean(scoreActionBusyId) || !hasActiveSubscription}
                            className="rounded-md bg-surface-container-low px-3 py-2 text-[10px] font-bold uppercase"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteScore(item.id)}
                            disabled={scoreActionBusyId === item.id || !hasActiveSubscription}
                            className="rounded-md bg-error px-3 py-2 text-[10px] font-bold uppercase text-white disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-8 md:col-span-5">
            <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-10 space-y-8">
              <div className="relative z-10 space-y-2">
                <h2 className="font-headline text-2xl font-bold tracking-tight">Active Philanthropy</h2>
                <p className="text-sm text-on-surface-variant">Your performance translates directly to social change.</p>
              </div>

              <div className="relative z-10 flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-surface-container-low text-xs font-bold text-primary">
                  {currentCharity?.name ? currentCharity.name.slice(0, 2).toUpperCase() : "CH"}
                </div>
                <div>
                  <h4 className="font-headline text-xl font-bold text-on-surface">{currentCharity?.name || "Choose a Charity"}</h4>
                  <p className="font-bold text-[10px] uppercase tracking-widest text-tertiary">
                    {currentCharity ? "Supporting active projects" : "No allocation selected"}
                  </p>
                </div>
              </div>

              <div className="relative z-10 space-y-4">
                <div className="flex items-end justify-between">
                  <span className="font-label text-sm font-bold">Contribution Level</span>
                  <span className="font-headline text-2xl font-black text-primary">{currentNormalizedContribution.toFixed(0)}%</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <div className="gradient-primary h-full rounded-full" style={{ width: `${currentNormalizedContribution}%` }} />
                </div>
                <p className="text-[10px] leading-relaxed text-on-surface-variant">
                  Your current contribution setting is applied to tournament-linked impact distribution.
                </p>
                <p className="text-xs font-semibold text-on-surface-variant">
                  Next cycle contribution {nextCycleContribution.toFixed(2)}% (applies next billing)
                </p>
                {nextBillingDateLabel ? (
                  <p className="text-[11px] text-on-surface-variant">
                    Effective on next billing date: {nextBillingDateLabel}
                  </p>
                ) : null}
                <p className="text-xs font-semibold text-primary">
                  Monthly Contribution {formatInr(Number.isFinite(monthlyCharityContribution) ? monthlyCharityContribution : 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-xs font-semibold text-tertiary">
                  Tracked This Month {formatInrFromCents(Number(donationSummary?.monthCents || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Total contributed {formatInrFromCents(Number(donationSummary?.totalCents || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  {" "}
                  ({(Number(donationSummary?.donationCount || 0)).toLocaleString()} contributions)
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Last 3 months {formatInrFromCents(Number(donationSummary?.threeMonthCents || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setShowAllocationEditor((prev) => !prev)}
                    className="rounded-xl border border-primary py-3 text-xs font-headline font-bold text-primary transition-colors hover:bg-[rgba(0,62,199,0.05)]"
                  >
                    {showAllocationEditor ? "Hide Charity Settings" : "Change Charity"}
                  </button>
                  <Link
                    to={currentCharity ? `/charities/${currentCharity.id}` : "/charities"}
                    className="rounded-xl bg-primary py-3 text-center text-xs font-headline font-bold text-white transition-colors hover:bg-primary/90"
                  >
                    Donate More
                  </Link>
                </div>
              </div>

              {showAllocationEditor ? (
                <form onSubmit={saveCharityPreference} className="relative z-10 grid gap-3">
                  <select
                    value={selectedCharityId}
                    onChange={(e) => setSelectedCharityId(e.target.value)}
                    required
                    className="h-12 rounded-xl bg-surface-container-low px-4 text-sm text-on-surface"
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
                    className="h-12 rounded-xl bg-surface-container-low px-4 text-sm text-on-surface"
                    required
                  />
                  <button
                    type="submit"
                    disabled={savingPreference || charities.length === 0}
                    className="gradient-primary rounded-xl py-3 font-headline font-bold text-white transition-all hover:scale-[1.01] disabled:opacity-50"
                  >
                    {savingPreference ? "Saving..." : "Save Allocation"}
                  </button>
                </form>
              ) : null}

              <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[rgba(0,62,199,0.05)] blur-3xl" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-12" id="draw-cycle">
          <div className="space-y-8 rounded-xl bg-surface-container-low p-8 md:col-span-8">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h2 className="font-headline text-2xl font-bold tracking-tight">Upcoming Draw Cycle</h2>
                <p className="text-xs font-medium uppercase tracking-widest text-on-surface-variant">Status: {drawStatusLabel}</p>
              </div>
              <p className="text-xs font-semibold text-on-surface-variant">Entries: {participationEntries}</p>
            </div>

            <div className="rounded-xl bg-surface-container-lowest p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Participation Snapshot</p>
              <p className="mt-2 text-sm text-on-surface-variant">Next draw: {nextDrawLabel}</p>
              {latestPublishedNumbers.length > 0 ? (
                <>
                  <p className="mt-2 text-sm text-on-surface-variant">
                    Last draw numbers: {latestPublishedNumbers.join(", ")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-primary">
                    You matched: {latestPublishedMatchCount} number{latestPublishedMatchCount === 1 ? "" : "s"}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-on-surface-variant">No published draw result yet.</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
              {drawCards.map((card) => (
                <div key={card.title} className="space-y-4 rounded-xl bg-surface-container-lowest p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5">
                  <p className="font-label text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{card.title}</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className={`material-symbols-outlined ${card.tone}`} style={{ fontVariationSettings: '"FILL" 1' }}>{card.icon}</span>
                    <span className="font-headline text-xl font-bold">{card.value}</span>
                  </div>
                  <div className={`flex items-center gap-2 text-[10px] font-bold ${card.tone}`}>
                    <span className="material-symbols-outlined text-[14px]">check_circle</span>
                    {card.status}
                  </div>
                </div>
              ))}
            </div>

            {latestWinner ? (
              <div className="rounded-xl bg-surface-container-lowest p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Draw Result</p>
                <p className="mt-2 text-sm text-on-surface-variant">
                  You won {formatInrFromCents(Number(latestWinner.prize_cents || 0), { maximumFractionDigits: 2 })} on a {latestWinner.match_tier}-match tier.
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Shared with {Number(latestWinner.shared_with_count || 1)} winner{Number(latestWinner.shared_with_count || 1) === 1 ? "" : "s"}.
                </p>
              </div>
            ) : null}

            {latestOutcomeMessage ? (
              <p className="rounded-xl bg-primary/10 p-3 text-sm font-semibold text-primary">{latestOutcomeMessage}</p>
            ) : null}
          </div>

          <div className="relative flex flex-col justify-between overflow-hidden rounded-xl bg-primary p-8 text-white md:col-span-4">
            <div className="relative z-10 space-y-6">
              <h3 className="font-headline text-xl font-bold tracking-tight">Winners Circle</h3>
              <p className="text-xs font-semibold text-white/80">
                Total Won: {formatInr(totalWon, { maximumFractionDigits: 2 })}
              </p>

              {(drawSummary?.winnings?.items || []).length === 0 ? (
                <p className="text-xs text-white/80">No winnings yet. Keep submitting rounds and stay active in the draw cycle.</p>
              ) : (
                <div className="space-y-4">
                  {recentWinners.map((winner) => (
                    <div key={winner.id} className="space-y-2 rounded-lg bg-[rgba(255,255,255,0.06)] p-3">
                      <p className="text-xs font-bold">Match {winner.match_tier}</p>
                      <p className="text-[10px] text-white/80">Prize {formatInrFromCents(Number(winner.prize_cents || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                      <p className="text-[10px] text-white/80">
                        Verification {verificationLabel(winner.verification_status)} | {payoutLabel(winner.payout_status)}
                      </p>
                      {winner.verification_status === "rejected" && winner.rejection_reason ? (
                        <p className="text-[10px] font-semibold text-[#ffd7d7]">
                          Reason: {winner.rejection_reason}
                        </p>
                      ) : null}

                      {winner.proof_access_url && winner.verification_status !== "rejected" ? (
                        <a href={winner.proof_access_url} target="_blank" rel="noreferrer" className="text-[10px] font-bold uppercase tracking-widest underline-offset-2 hover:underline">
                          View Proof
                        </a>
                      ) : (
                        <div className="grid gap-2">
                          {winner.proof_access_url && winner.verification_status === "rejected" ? (
                            <a href={winner.proof_access_url} target="_blank" rel="noreferrer" className="text-[10px] font-bold uppercase tracking-widest underline-offset-2 hover:underline">
                              View Previous Proof
                            </a>
                          ) : null}
                          <input
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.pdf"
                            onChange={(e) =>
                              setProofFiles((prev) => ({
                                ...prev,
                                [winner.id]: e.target.files?.[0] || null,
                              }))
                            }
                            className="rounded-lg bg-white/10 p-2 text-[10px] file:mr-2 file:rounded file:border-0 file:bg-white file:px-2 file:py-1 file:text-[10px] file:font-bold file:text-primary"
                          />
                          <button
                            type="button"
                            onClick={() => uploadProof(winner.id)}
                            disabled={proofBusyId === winner.id || !proofFiles[winner.id] || winner.payout_status === "paid" || winner.verification_status === "approved" || !hasActiveSubscription}
                            className="rounded-lg bg-white/90 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-primary disabled:opacity-50"
                          >
                            {proofBusyId === winner.id ? "Uploading..." : winner.verification_status === "rejected" ? "Re-Upload Proof" : "Upload Proof"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="relative z-10 mt-6 pt-4">
              <Link to="/admin" className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest transition-transform hover:translate-x-1">
                Proof & Verification
                <span className="material-symbols-outlined text-sm">open_in_new</span>
              </Link>
            </div>

            <div className="absolute -bottom-4 -right-4 opacity-10">
              <span className="material-symbols-outlined text-[120px]">workspace_premium</span>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
