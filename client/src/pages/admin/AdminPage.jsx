import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { apiDelete, apiGet, apiPatch, apiPost } from "../../lib/api";
import AdminShell from "./components/AdminShell";
import CharitiesSection from "./components/CharitiesSection";
import DrawSection from "./components/DrawSection";
import OverviewSection from "./components/OverviewSection";
import ReportsSection from "./components/ReportsSection";
import UsersSection from "./components/UsersSection";
import WinnersSection from "./components/WinnersSection";

function monthIso(value) {
  return value ? `${value}-01` : undefined;
}

function monthInputValue(dateValue) {
  if (!dateValue) {
    return "";
  }

  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}`;
}

function previousMonth(yyyyMm) {
  if (!yyyyMm) {
    return "";
  }

  const [year, month] = yyyyMm.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, 1));
  date.setUTCMonth(date.getUTCMonth() - 1);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function nextMonth(yyyyMm) {
  if (!yyyyMm) {
    return "";
  }

  const [year, month] = yyyyMm.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, 1));
  date.setUTCMonth(date.getUTCMonth() + 1);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function AdminPage() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [mode, setMode] = useState("weighted");
  const [month, setMonth] = useState("");

  const [overview, setOverview] = useState(null);
  const [validation, setValidation] = useState(null);
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [previousReport, setPreviousReport] = useState(null);
  const [simulationPreview, setSimulationPreview] = useState(null);
  const [drawMonths, setDrawMonths] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [charities, setCharities] = useState([]);
  const [charityContributionStats, setCharityContributionStats] = useState(null);
  const [payoutQueue, setPayoutQueue] = useState([]);
  const [allWinners, setAllWinners] = useState([]);
  const [winnersMonthFilter, setWinnersMonthFilter] = useState("");
  const [alerts, setAlerts] = useState({
    pendingVerificationCount: 0,
    pendingPayoutCount: 0,
    failedPaymentsCount: 0,
  });
  const [activityFeed, setActivityFeed] = useState([]);
  const [platformUserCount, setPlatformUserCount] = useState(0);

  const [subscriberSearch, setSubscriberSearch] = useState("");
  const [subscriberRoleFilter, setSubscriberRoleFilter] = useState("");
  const [subscriberStatusFilter, setSubscriberStatusFilter] = useState("");

  const [openCreateCharity, setOpenCreateCharity] = useState(false);
  const [charityDraft, setCharityDraft] = useState({
    name: "",
    slug: "",
    description: "",
    location: "",
    websiteUrl: "",
    imageUrl: "",
    isFeatured: false,
    isActive: true,
    allocationPercent: "0",
    primaryFocus: "Education",
  });
  const [charityMetrics, setCharityMetrics] = useState([{ name: "", unit: "" }]);

  useEffect(() => {
    const nextTab = searchParams.get("tab") || "overview";
    setActiveTab(nextTab);
  }, [searchParams]);

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      params.set("tab", nextTab);
      return params;
    });
  }

  async function loadOverview(monthValue) {
    if (!session?.access_token) {
      return;
    }

    const query = monthValue ? `?month=${monthIso(monthValue)}` : "";
    const payload = await apiGet(`/api/draws/admin/overview${query}`, session.access_token);
    setOverview(payload || null);
  }

  async function loadDrawMonths() {
    if (!session?.access_token) {
      return null;
    }

    const payload = await apiGet("/api/draws/admin/months", session.access_token);
    setDrawMonths(payload.items || []);
    return payload;
  }

  async function loadValidation(monthValue) {
    if (!session?.access_token) {
      return;
    }

    const query = monthValue ? `?month=${monthIso(monthValue)}` : "";
    const payload = await apiGet(`/api/draws/admin/month-validation${query}`, session.access_token);
    setValidation(payload || null);
  }

  async function loadMonthlyReport(monthValue) {
    if (!session?.access_token) {
      return;
    }

    const query = monthValue ? `?month=${monthIso(monthValue)}` : "";
    const payload = await apiGet(`/api/admin/reports/monthly${query}`, session.access_token);
    setMonthlyReport(payload || null);

    const previous = previousMonth(monthValue || new Date().toISOString().slice(0, 7));
    if (previous) {
      const previousPayload = await apiGet(`/api/admin/reports/monthly?month=${monthIso(previous)}`, session.access_token);
      setPreviousReport(previousPayload || null);
    }
  }

  async function loadAllWinners(monthFilter = winnersMonthFilter) {
    if (!session?.access_token) {
      return;
    }

    const query = monthFilter ? `?month=${monthIso(monthFilter)}` : "";
    const payload = await apiGet(`/api/admin/payouts${query}`, session.access_token);
    setAllWinners(payload.items || []);
  }

  async function loadSubscribers() {
    if (!session?.access_token) {
      return;
    }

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

    const suffix = params.toString() ? `?${params.toString()}` : "";
    const payload = await apiGet(`/api/admin/subscribers${suffix}`, session.access_token);
    setSubscribers(payload.items || []);
  }

  async function loadPlatformUserCount() {
    if (!session?.access_token) {
      return;
    }

    const payload = await apiGet("/api/admin/subscribers", session.access_token);
    setPlatformUserCount(Number(payload.count || 0));
  }

  async function loadCharities() {
    if (!session?.access_token) {
      return;
    }

    const payload = await apiGet("/api/admin/charities", session.access_token);
    setCharities(payload.items || []);
  }

  async function loadCharityContributions() {
    if (!session?.access_token) {
      return;
    }

    const payload = await apiGet("/api/admin/charities/contributions", session.access_token);
    setCharityContributionStats(payload || null);
  }

  async function loadPayoutQueue() {
    if (!session?.access_token) {
      return;
    }

    const payload = await apiGet("/api/admin/payouts?verificationStatus=pending", session.access_token);
    setPayoutQueue(payload.items || []);
  }

  async function loadAlerts() {
    if (!session?.access_token) {
      return;
    }

    const payload = await apiGet("/api/admin/alerts", session.access_token);
    setAlerts(payload.alerts || {
      pendingVerificationCount: 0,
      pendingPayoutCount: 0,
      failedPaymentsCount: 0,
    });
  }

  async function loadActivityFeed() {
    if (!session?.access_token) {
      return;
    }

    const payload = await apiGet("/api/admin/activity?limit=8", session.access_token);
    setActivityFeed(payload.items || []);
  }

  async function loadSubscriberScores(userId) {
    if (!session?.access_token) {
      return [];
    }

    const payload = await apiGet(`/api/admin/subscribers/${userId}/scores`, session.access_token);
    return payload.items || [];
  }

  async function updateSubscriberScore(userId, scoreId, body) {
    if (!session?.access_token) {
      return [];
    }

    const payload = await apiPatch(`/api/admin/subscribers/${userId}/scores/${scoreId}`, session.access_token, body);
    return payload.items || [];
  }

  async function deleteSubscriberScore(userId, scoreId) {
    if (!session?.access_token) {
      return [];
    }

    const payload = await apiDelete(`/api/admin/subscribers/${userId}/scores/${scoreId}`, session.access_token);
    return payload.items || [];
  }

  async function refreshAll() {
    setBusy(true);
    setError("");

    try {
      const drawMonthPayload = await loadDrawMonths();
      const resolvedMonth = month || monthInputValue(drawMonthPayload?.defaultMonth);

      if (!month && resolvedMonth) {
        setMonth(resolvedMonth);
      }

      await Promise.all([
        loadOverview(resolvedMonth),
        loadValidation(resolvedMonth),
        loadMonthlyReport(resolvedMonth),
        loadAllWinners(winnersMonthFilter),
        loadPlatformUserCount(),
        loadSubscribers(),
        loadCharities(),
        loadCharityContributions(),
        loadPayoutQueue(),
        loadAlerts(),
        loadActivityFeed(),
      ]);
    } catch (err) {
      setError(err.message || "Failed to refresh admin data");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }

    refreshAll();
  }, [session, month]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!session?.access_token || activeTab !== "winners") {
      return;
    }

    loadAllWinners(winnersMonthFilter).catch((err) => {
      setError(err.message || "Failed to load winners");
    });
  }, [activeTab, session, winnersMonthFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runDrawAction(action, options = {}) {
    if (!session?.access_token) {
      return;
    }

    const currentMonth = new Date().toISOString().slice(0, 7);
    const selectedMonth = month || "";
    const targetMonth = options.preferNextMonth
      ? nextMonth(selectedMonth || currentMonth)
      : selectedMonth;
    const targetMonthIso = monthIso(targetMonth || currentMonth);
    const canUseSimulatedNumbers = action === "publish"
      && simulationPreview?.month === targetMonthIso
      && Array.isArray(simulationPreview?.numbers)
      && simulationPreview.numbers.length === 5;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = await apiPost(`/api/draws/${action}`, session.access_token, {
        mode,
        month: targetMonthIso,
        ...(canUseSimulatedNumbers ? { numbers: simulationPreview.numbers } : {}),
      });

      if (targetMonth && targetMonth !== month) {
        setMonth(targetMonth);
      }

      if (action === "simulate") {
        setSimulationPreview({
          month: payload?.draw?.draw_month || targetMonthIso,
          mode: payload?.summary?.mode || mode,
          numbers: payload?.summary?.numbers || [],
          summary: payload?.summary || null,
          preview: payload?.preview || null,
          simulatedAt: new Date().toISOString(),
        });
      }

      if (action === "publish") {
        setSimulationPreview(null);
      }

      setMessage(payload.message || `${action} completed`);
      await Promise.all([loadOverview(), loadValidation(), loadMonthlyReport(), loadPayoutQueue(), loadAlerts(), loadActivityFeed()]);
    } catch (err) {
      const errMessage = err.message || `${action} failed`;

      if (
        action === "publish"
        && /already published/i.test(errMessage)
      ) {
        try {
          const retryMonth = nextMonth(targetMonth || selectedMonth || currentMonth);
          const retryMonthIso = monthIso(retryMonth);
          const retryCanUseSimulatedNumbers = simulationPreview?.month === retryMonthIso
            && Array.isArray(simulationPreview?.numbers)
            && simulationPreview.numbers.length === 5;
          const retryPayload = await apiPost("/api/draws/publish", session.access_token, {
            mode,
            month: retryMonthIso,
            ...(retryCanUseSimulatedNumbers ? { numbers: simulationPreview.numbers } : {}),
          });

          setMonth(retryMonth);
          setSimulationPreview(null);
          setMessage(retryPayload.message || `publish completed for ${retryMonth}`);
          await Promise.all([loadOverview(), loadValidation(), loadMonthlyReport(), loadPayoutQueue(), loadAlerts(), loadActivityFeed()]);
        } catch (retryError) {
          setError(retryError.message || "publish failed");
        }
      } else {
        setError(errMessage);
      }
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
      await Promise.all([loadOverview(month), loadPayoutQueue(), loadMonthlyReport(month), loadAlerts(), loadActivityFeed(), loadAllWinners(winnersMonthFilter)]);
      setMessage("Winner marked as paid.");
    } catch (err) {
      setError(err.message || "Failed to mark paid");
    } finally {
      setBusy(false);
    }
  }

  async function reviewWinner(winnerId, verificationStatus, rejectionReason = "") {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/draws/winners/${winnerId}/review`, session.access_token, {
        verificationStatus,
        rejectionReason,
      });
      await Promise.all([loadOverview(month), loadPayoutQueue(), loadMonthlyReport(month), loadAlerts(), loadActivityFeed(), loadAllWinners(winnersMonthFilter)]);
      setMessage(`Winner ${verificationStatus}.`);
    } catch (err) {
      setError(err.message || "Failed to review winner");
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
      setMessage("Subscriber role updated.");
    } catch (err) {
      setError(err.message || "Failed to update subscriber");
    } finally {
      setBusy(false);
    }
  }

  async function updateSubscriberProfile(userId, updates) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/admin/subscribers/${userId}`, session.access_token, updates);
      await loadSubscribers();
      setMessage("Subscriber profile updated.");
    } catch (err) {
      setError(err.message || "Failed to update subscriber profile");
    } finally {
      setBusy(false);
    }
  }

  async function manageSubscriberSubscription(userId, action, planType) {
    if (!session?.access_token) {
      return;
    }

    if (action === "cancel") {
      const confirmed = window.confirm("Cancel this subscriber's renewal at period end?");
      if (!confirmed) {
        return;
      }
    }

    setBusy(true);
    setError("");

    try {
      if (action === "cancel") {
        await apiPost(`/api/admin/subscribers/${userId}/subscription/cancel`, session.access_token, {});
        setMessage("Subscription set to cancel at period end.");
      } else if (action === "resume") {
        await apiPost(`/api/admin/subscribers/${userId}/subscription/resume`, session.access_token, {});
        setMessage("Subscription renewal resumed.");
      } else if (action === "switch-plan") {
        await apiPost(`/api/admin/subscribers/${userId}/subscription/switch-plan`, session.access_token, { planType });
        setMessage(`Subscription switched to ${planType}.`);
      } else {
        throw new Error("Unsupported subscription action");
      }

      await loadSubscribers();
    } catch (err) {
      setError(err.message || "Failed to manage subscription");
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
      const payload = {
        name: charityDraft.name,
        slug: charityDraft.slug,
        description: charityDraft.description,
        location: charityDraft.location,
        websiteUrl: charityDraft.websiteUrl,
        imageUrl: charityDraft.imageUrl,
        isFeatured: charityDraft.isFeatured,
        isActive: charityDraft.isActive,
        upcomingEvents: [
          {
            type: "admin_meta",
            allocationPercent: Number(charityDraft.allocationPercent || 0),
            primaryFocus: charityDraft.primaryFocus,
            metrics: charityMetrics.filter((item) => item.name.trim()),
          },
        ],
      };

      await apiPost("/api/admin/charities", session.access_token, payload);
      setOpenCreateCharity(false);
      setCharityDraft({
        name: "",
        slug: "",
        description: "",
        location: "",
        websiteUrl: "",
        imageUrl: "",
        isFeatured: false,
        isActive: true,
        allocationPercent: "0",
        primaryFocus: "Education",
      });
      setCharityMetrics([{ name: "", unit: "" }]);
      await loadCharities();
      setMessage("Charity created.");
    } catch (err) {
      setError(err.message || "Failed to create charity");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCharity(charityId, updates) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiPatch(`/api/admin/charities/${charityId}`, session.access_token, updates);
      await loadCharities();
      setMessage("Charity updated.");
    } catch (err) {
      setError(err.message || "Failed to update charity");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCharity(charityId) {
    if (!session?.access_token) {
      return;
    }

    const confirmed = window.confirm("Deactivate this charity? Existing history remains and users can reselect another active charity.");
    if (!confirmed) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await apiDelete(`/api/admin/charities/${charityId}`, session.access_token);
      await loadCharities();
      await loadCharityContributions();
      setMessage("Charity deactivated.");
    } catch (err) {
      setError(err.message || "Failed to delete charity");
    } finally {
      setBusy(false);
    }
  }

  const stats = useMemo(() => {
    const totalUsers = Number(platformUserCount || 0);
    const totalPoolCents = Number(monthlyReport?.summary?.totalPoolCents || 0);
    const charityImpactCents = Number(monthlyReport?.summary?.independentDonationTotalCents || 0);
    const eligibleEntries = Number(validation?.counts?.entries || 0);
    const charityAllocation = totalPoolCents > 0
      ? Math.min(100, Math.round((charityImpactCents / totalPoolCents) * 100))
      : 0;

    const prevPool = Number(previousReport?.summary?.totalPoolCents || 0);
    const poolGrowth = prevPool > 0 ? ((totalPoolCents - prevPool) / prevPool) * 100 : null;

    const currentActiveSubscribers = Number(monthlyReport?.summary?.activeSubscribers || 0);
    const previousActiveSubscribers = Number(previousReport?.summary?.activeSubscribers || 0);
    const userGrowth = previousActiveSubscribers > 0
      ? ((currentActiveSubscribers - previousActiveSubscribers) / previousActiveSubscribers) * 100
      : null;

    const totalChecks = 4;
    const passingChecks = [
      validation?.checks?.drawExists,
      validation?.checks?.published,
      validation?.checks?.hasPrizePoolRow,
      validation?.checks?.rolloverExpectedWhenNoTier5,
    ].filter(Boolean).length;

    const drawEfficiency = totalChecks > 0 ? Math.round((passingChecks / totalChecks) * 1000) / 10 : 0;

    return {
      totalUsers,
      totalPoolCents,
      charityImpactCents,
      eligibleEntries,
      charityAllocation,
      drawEfficiency,
      userGrowthLabel: userGrowth === null ? "N/A" : `${userGrowth >= 0 ? "+" : ""}${userGrowth.toFixed(1)}%`,
      poolGrowthLabel: poolGrowth === null ? "N/A" : `${poolGrowth >= 0 ? "+" : ""}${poolGrowth.toFixed(1)}%`,
    };
  }, [monthlyReport, previousReport, platformUserCount, validation]);

  const winners = overview?.winners || [];
  const winnersList = allWinners.length > 0 ? allWinners : winners;

  return (
    <AdminShell
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      {activeTab === "overview" ? (
        <OverviewSection
          stats={stats}
          alerts={alerts}
          activityFeed={activityFeed}
          drawSnapshot={overview}
        />
      ) : null}

      {activeTab === "user" ? (
        <UsersSection
          subscribers={subscribers}
          search={subscriberSearch}
          onSearchChange={setSubscriberSearch}
          roleFilter={subscriberRoleFilter}
          onRoleFilterChange={setSubscriberRoleFilter}
          statusFilter={subscriberStatusFilter}
          onStatusFilterChange={setSubscriberStatusFilter}
          onApplyFilters={loadSubscribers}
          busy={busy}
          onRoleUpdate={updateSubscriberRole}
          onProfileUpdate={updateSubscriberProfile}
          onManageSubscription={manageSubscriberSubscription}
          onLoadScores={loadSubscriberScores}
          onUpdateScore={updateSubscriberScore}
          onDeleteScore={deleteSubscriberScore}
        />
      ) : null}

      {activeTab === "draw" ? (
        <DrawSection
          busy={busy}
          month={month}
          setMonth={setMonth}
          availableDrawMonths={drawMonths}
          mode={mode}
          setMode={setMode}
          stats={stats}
          validation={validation}
          winners={winners}
          simulationPreview={simulationPreview}
          onRunSimulation={() => runDrawAction("simulate")}
          onPublishDraw={() => runDrawAction("publish")}
        />
      ) : null}

      {activeTab === "charity" ? (
        <CharitiesSection
          charities={charities}
          busy={busy}
          openModal={openCreateCharity}
          setOpenModal={setOpenCreateCharity}
          draft={charityDraft}
          setDraft={setCharityDraft}
          metrics={charityMetrics}
          setMetrics={setCharityMetrics}
          onCreateCharity={createCharity}
          onToggleCharity={toggleCharity}
          onDeleteCharity={deleteCharity}
          contributionStats={charityContributionStats}
        />
      ) : null}

      {activeTab === "winners" ? (
        <WinnersSection
          busy={busy}
          winners={winnersList}
          payoutQueue={payoutQueue}
          availableDrawMonths={drawMonths}
          monthFilter={winnersMonthFilter}
          onMonthFilterChange={setWinnersMonthFilter}
          onMarkPaid={markPaid}
          onReviewWinner={reviewWinner}
        />
      ) : null}

      {activeTab === "reports" ? (
        <ReportsSection
          stats={stats}
          monthlyReport={monthlyReport}
          previousReport={previousReport}
          month={month}
          setMonth={setMonth}
          availableDrawMonths={drawMonths}
        />
      ) : null}

      {error ? <p className="mt-6 text-sm font-semibold text-red-700">{error}</p> : null}
      {message ? <p className="mt-2 text-sm font-semibold text-emerald-700">{message}</p> : null}
    </AdminShell>
  );
}
