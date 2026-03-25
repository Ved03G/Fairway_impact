import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { signOut, useAuth } from "../context/AuthContext";
import { apiGet, apiPatch, apiPost } from "../lib/api";

export default function SettingsPage() {
  const { session, isAdmin } = useAuth();
  const [subscription, setSubscription] = useState(null);
  const [charities, setCharities] = useState([]);
  const [charityId, setCharityId] = useState("");
  const [contributionPercent, setContributionPercent] = useState("10");

  const [notificationSettings, setNotificationSettings] = useState({
    emailNotifications: true,
    drawReminders: true,
    marketingUpdates: false,
  });

  const [busy, setBusy] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }

    Promise.all([
      apiGet("/api/auth/me", session.access_token),
      apiGet("/api/charities", session.access_token),
      apiGet("/api/charities/preference/me", session.access_token),
      apiGet("/api/subscriptions/me", session.access_token),
    ])
      .then(([mePayload, charitiesPayload, preferencePayload, subscriptionPayload]) => {
        const defaultNotifications = mePayload?.user?.metadata?.notificationSettings;
        if (defaultNotifications) {
          setNotificationSettings({
            emailNotifications: Boolean(defaultNotifications.emailNotifications),
            drawReminders: Boolean(defaultNotifications.drawReminders),
            marketingUpdates: Boolean(defaultNotifications.marketingUpdates),
          });
        }

        const charityItems = charitiesPayload?.items || [];
        setCharities(charityItems);

        const preference = preferencePayload?.preference;
        if (preference) {
          setCharityId(preference.charity_id || "");
          setContributionPercent(String(preference.contribution_percent ?? 10));
        } else if (charityItems.length > 0) {
          setCharityId(charityItems[0].id);
          setContributionPercent("10");
        }

        setSubscription(subscriptionPayload?.subscription || null);
      })
      .catch((err) => setError(err.message || "Failed to load settings"));
  }, [session]);

  async function saveNotifications(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await apiPatch("/api/auth/me", session.access_token, { notificationSettings });
      setMessage("Notification settings saved.");
    } catch (err) {
      setError(err.message || "Failed to save notifications");
    } finally {
      setBusy(false);
    }
  }

  async function savePreference(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setSavingPreference(true);
    setError("");
    setMessage("");

    try {
      await apiPost("/api/charities/preference", session.access_token, {
        charityId,
        contributionPercent: Number(contributionPercent),
      });
      setMessage("Charity allocation settings saved.");
    } catch (err) {
      setError(err.message || "Failed to save charity preference");
    } finally {
      setSavingPreference(false);
    }
  }

  async function openBillingPortal() {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const payload = await apiPost("/api/subscriptions/portal-session", session.access_token, {});
      if (!payload.url) {
        throw new Error("Billing portal URL is missing");
      }
      window.location.href = payload.url;
    } catch (err) {
      setError(err.message || "Failed to open billing portal");
      setBusy(false);
    }
  }

  const homePath = isAdmin ? "/admin" : "/dashboard";
  const profilePath = isAdmin ? "/admin/profile" : "/profile";

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-10 md:px-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-4xl font-black tracking-tight text-on-surface">Settings</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Control notifications, subscription, and allocation preferences.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={homePath} className="rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface">
            Back
          </Link>
          <Link to={profilePath} className="rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface">
            Profile
          </Link>
          <button type="button" onClick={signOut} className="rounded-full bg-error px-4 py-2 text-sm font-semibold text-white">
            Logout
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <form onSubmit={saveNotifications} className="space-y-5 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Notifications</h2>

          <label className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
            <span className="text-sm font-semibold">Email Notifications</span>
            <input
              type="checkbox"
              checked={notificationSettings.emailNotifications}
              onChange={(event) => setNotificationSettings((current) => ({ ...current, emailNotifications: event.target.checked }))}
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
            <span className="text-sm font-semibold">Draw Reminders</span>
            <input
              type="checkbox"
              checked={notificationSettings.drawReminders}
              onChange={(event) => setNotificationSettings((current) => ({ ...current, drawReminders: event.target.checked }))}
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
            <span className="text-sm font-semibold">Marketing Updates</span>
            <input
              type="checkbox"
              checked={notificationSettings.marketingUpdates}
              onChange={(event) => setNotificationSettings((current) => ({ ...current, marketingUpdates: event.target.checked }))}
            />
          </label>

          <button type="submit" disabled={busy} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
            {busy ? "Saving..." : "Save Notifications"}
          </button>
        </form>

        <form onSubmit={savePreference} className="space-y-5 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="font-headline text-2xl font-bold">Charity Allocation</h2>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Preferred Charity</label>
            <select
              value={charityId}
              onChange={(event) => setCharityId(event.target.value)}
              className="w-full rounded-xl bg-surface-container-low px-4 py-3"
              required
            >
              {charities.length === 0 ? <option value="">No charities available</option> : null}
              {charities.map((charity) => (
                <option key={charity.id} value={charity.id}>
                  {charity.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Contribution Percent</label>
            <input
              type="number"
              min="10"
              max="100"
              step="0.01"
              value={contributionPercent}
              onChange={(event) => setContributionPercent(event.target.value)}
              className="w-full rounded-xl bg-surface-container-low px-4 py-3"
              required
            />
          </div>

          <button type="submit" disabled={savingPreference} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
            {savingPreference ? "Saving..." : "Save Allocation"}
          </button>
        </form>
      </div>

      <section className="mt-8 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <h2 className="font-headline text-2xl font-bold">Subscription</h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          Status: {subscription?.status || "inactive"} | Plan: {subscription?.plan_type || "none"}
        </p>
        <p className="mt-1 text-sm text-on-surface-variant">
          Next renewal: {subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : "N/A"}
        </p>

        <button
          type="button"
          onClick={openBillingPortal}
          disabled={busy || !subscription?.stripe_customer_id}
          className="mt-4 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          Open Billing Portal
        </button>
      </section>

      {error ? <p className="mt-6 text-sm font-semibold text-red-700">{error}</p> : null}
      {message ? <p className="mt-2 text-sm font-semibold text-emerald-700">{message}</p> : null}
    </main>
  );
}
