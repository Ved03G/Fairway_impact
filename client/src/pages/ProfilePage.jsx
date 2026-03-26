import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import UserTopNav from "../components/UserTopNav";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPatch, apiPost } from "../lib/api";
import { formatInrFromCents } from "../lib/currency";
import { assertSupabaseClient } from "../lib/supabase";
import AdminShell from "./admin/components/AdminShell";

function statusLabel(value) {
  const status = String(value || "inactive").toLowerCase();

  if (status === "active" || status === "trialing") {
    return "Active";
  }

  if (status === "canceled") {
    return "Canceled";
  }

  if (status === "past_due") {
    return "Past Due";
  }

  return "Inactive";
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

export default function ProfilePage() {
  const { session, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("subscriber");
  const [createdAt, setCreatedAt] = useState("");
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [countryCode, setCountryCode] = useState("");

  const [subscription, setSubscription] = useState(null);
  const [adminActivity, setAdminActivity] = useState({
    drawsPublishedByAdmin: 0,
    winnersReviewedByAdmin: 0,
    paidWinnersTotal: 0,
  });

  const [charities, setCharities] = useState([]);
  const [selectedCharityId, setSelectedCharityId] = useState("");
  const [contributionPercent, setContributionPercent] = useState("10");
  const [currentContributionPercent, setCurrentContributionPercent] = useState("10");
  const [nextContributionPercent, setNextContributionPercent] = useState("10");
  const [donationSummary, setDonationSummary] = useState({
    totalCents: 0,
    monthCents: 0,
    threeMonthCents: 0,
    donationCount: 0,
  });

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }

    const token = session.access_token;

    Promise.all([
      apiGet("/api/auth/me", token),
      apiGet("/api/subscriptions/me", token),
    ])
      .then(([mePayload, subscriptionPayload]) => {
        setEmail(mePayload.user?.email || "");
        setRole(mePayload.profile?.role || "subscriber");
        setCreatedAt(mePayload.profile?.created_at || "");
        setFullName(mePayload.profile?.full_name || mePayload.user?.metadata?.full_name || "");
        setAvatarUrl(mePayload.profile?.avatar_url || "");
        setCountryCode(mePayload.profile?.country_code || "");
        setSubscription(subscriptionPayload?.subscription || null);
      })
      .catch((err) => setError(err.message || "Failed to load profile"));

    if (isAdmin) {
      apiGet("/api/admin/activity-summary", token)
        .then((payload) => {
          setAdminActivity(payload.summary || {
            drawsPublishedByAdmin: 0,
            winnersReviewedByAdmin: 0,
            paidWinnersTotal: 0,
          });
        })
        .catch(() => {
          setAdminActivity({
            drawsPublishedByAdmin: 0,
            winnersReviewedByAdmin: 0,
            paidWinnersTotal: 0,
          });
        });
      return;
    }

    Promise.all([
      apiGet("/api/charities", token),
      apiGet("/api/charities/preference/me", token),
      apiGet("/api/charities/donations/me/summary", token),
    ])
      .then(([charitiesPayload, preferencePayload, donationPayload]) => {
        const charityItems = charitiesPayload.items || [];
        setCharities(charityItems);

        const preference = preferencePayload.preference;
        if (preference?.charity_id) {
          setSelectedCharityId(preference.charity_id);
          setCurrentContributionPercent(String(preference.current_contribution_percent ?? preference.contribution_percent ?? 10));
          setNextContributionPercent(String(preference.next_contribution_percent ?? preference.contribution_percent ?? 10));
          setContributionPercent(String(preference.next_contribution_percent ?? preference.contribution_percent ?? 10));
        } else if (charityItems.length > 0) {
          setSelectedCharityId(charityItems[0].id);
          setCurrentContributionPercent("10");
          setNextContributionPercent("10");
          setContributionPercent("10");
        }

        setDonationSummary(donationPayload?.summary || {
          totalCents: 0,
          monthCents: 0,
          threeMonthCents: 0,
          donationCount: 0,
        });
      })
      .catch(() => {
        setCharities([]);
      });
  }, [session, isAdmin]);

  async function saveProfile(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = await apiPatch("/api/auth/me", session.access_token, {
        fullName,
        avatarUrl,
        countryCode,
      });
      setRole(payload.profile?.role || role);
      setCreatedAt(payload.profile?.created_at || createdAt);
      setMessage("Profile saved successfully.");
    } catch (err) {
      setError(err.message || "Failed to save profile");
    } finally {
      setBusy(false);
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

  async function startStripeCheckout(planType) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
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
      setError(err.message || "Failed to start checkout");
      setBusy(false);
    }
  }

  async function updateCancellation(action) {
    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await apiPost(`/api/subscriptions/${action}`, session.access_token, {});
      const refreshed = await apiGet("/api/subscriptions/me", session.access_token);
      setSubscription(refreshed.subscription || null);
      setMessage(action === "cancel" ? "Subscription will cancel at period end." : "Subscription resumed.");
    } catch (err) {
      setError(err.message || "Failed to update subscription");
    } finally {
      setBusy(false);
    }
  }

  async function saveCharityPreference(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setPreferenceBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = await apiPost("/api/charities/preference", session.access_token, {
        charityId: selectedCharityId,
        contributionPercent: Number(contributionPercent),
      });

      const preference = payload.preference;
      setCurrentContributionPercent(String(preference?.current_contribution_percent ?? preference?.contribution_percent ?? 10));
      setNextContributionPercent(String(preference?.next_contribution_percent ?? preference?.contribution_percent ?? 10));
      setContributionPercent(String(preference?.next_contribution_percent ?? preference?.contribution_percent ?? 10));
      setMessage(payload.message || "Charity preference updated.");
    } catch (err) {
      setError(err.message || "Failed to update charity settings");
    } finally {
      setPreferenceBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();

    if (!newPassword || newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Password confirmation does not match.");
      return;
    }

    setPasswordBusy(true);
    setError("");
    setMessage("");

    try {
      const client = assertSupabaseClient();
      const { error: updateError } = await client.auth.updateUser({ password: newPassword });

      if (updateError) {
        throw updateError;
      }

      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password updated successfully.");
    } catch (err) {
      setError(err.message || "Failed to update password");
    } finally {
      setPasswordBusy(false);
    }
  }

  if (isAdmin) {
    return (
      <AdminShell activeTab="" onTabChange={(tab) => navigate(`/admin?tab=${tab}`)}>
        <div className="mx-auto min-h-full w-full max-w-6xl px-0 pb-10 pt-2 md:px-2">
        <header className="mb-8">
          <h1 className="font-headline text-4xl font-black tracking-tight text-on-surface">Admin Profile</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Identity, permissions, and admin activity controls.</p>
        </header>

        <section className="mb-8 grid gap-4 md:grid-cols-3">
          <article className="panel-polish elevate-soft rounded-xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Email</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">{email || "-"}</p>
          </article>
          <article className="panel-polish elevate-soft rounded-xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Role</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">{role || "admin"}</p>
          </article>
          <article className="panel-polish elevate-soft rounded-xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Member Since</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">
              {createdAt ? new Date(createdAt).toLocaleDateString() : "-"}
            </p>
          </article>
        </section>

        <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <form onSubmit={saveProfile} className="panel-polish elevate-soft space-y-5 rounded-2xl p-6">
            <h2 className="font-headline text-2xl font-bold">Identity</h2>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Full Name</label>
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="Admin name" />
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Avatar URL</label>
              <input value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="https://..." />
            </div>
            <button type="submit" disabled={busy} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
              {busy ? "Saving..." : "Save Profile"}
            </button>
          </form>

          <article className="panel-polish elevate-soft space-y-4 rounded-2xl p-6">
            <h2 className="font-headline text-2xl font-bold">Permissions</h2>
            <ul className="space-y-2 text-sm text-on-surface-variant">
              <li>Access: User Management</li>
              <li>Access: Draw Management</li>
              <li>Access: Charity Management</li>
              <li>Access: Winners Management</li>
              <li>Access: Analytics</li>
            </ul>
            <div className="grid gap-2 sm:grid-cols-2">
              <Link to="/admin" className="rounded-xl bg-surface-container-low px-4 py-3 text-sm font-bold text-center">Go to Dashboard</Link>
              <Link to="/admin" className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-center text-white">Quick Actions</Link>
            </div>
          </article>
        </section>

        <section className="mt-8 grid gap-8 lg:grid-cols-2">
          <article className="panel-polish elevate-soft rounded-2xl p-6">
            <h2 className="font-headline text-2xl font-bold">Admin Activity</h2>
            <div className="mt-4 space-y-2 text-sm text-on-surface-variant">
              <p>Draws Published: <strong className="text-on-surface">{Number(adminActivity.drawsPublishedByAdmin || 0).toLocaleString()}</strong></p>
              <p>Winners Reviewed: <strong className="text-on-surface">{Number(adminActivity.winnersReviewedByAdmin || 0).toLocaleString()}</strong></p>
              <p>Payouts Processed: <strong className="text-on-surface">{Number(adminActivity.paidWinnersTotal || 0).toLocaleString()}</strong></p>
            </div>
          </article>

          <form onSubmit={changePassword} className="panel-polish elevate-soft space-y-5 rounded-2xl p-6">
            <h2 className="font-headline text-2xl font-bold">Security</h2>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">New Password</label>
              <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" minLength={8} required />
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Confirm Password</label>
              <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" minLength={8} required />
            </div>
            <button type="submit" disabled={passwordBusy} className="rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
              {passwordBusy ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>

        {error ? <p className="mt-6 text-sm font-semibold text-red-700">{error}</p> : null}
        {message ? <p className="mt-2 text-sm font-semibold text-emerald-700">{message}</p> : null}
        </div>
      </AdminShell>
    );
  }

  const subscriptionSource = normalizeSubscriptionSource(subscription);
  const isDemoSubscription = subscriptionSource === "seed";

  return (
    <>
      <UserTopNav />
      <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-10 pt-32 md:px-8">
        <header className="mb-8">
          <h1 className="font-headline text-4xl font-black tracking-tight text-on-surface">Profile</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Identity, account control, subscription, and charity preferences.</p>
        </header>

        <section className="mb-8 grid gap-4 md:grid-cols-3">
          <article className="panel-polish elevate-soft rounded-xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Email</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">{email || "-"}</p>
          </article>
          <article className="panel-polish elevate-soft rounded-xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Role</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">{role}</p>
          </article>
          <article className="panel-polish elevate-soft rounded-xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Member Since</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">
              {createdAt ? new Date(createdAt).toLocaleDateString() : "-"}
            </p>
          </article>
        </section>

        <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <form onSubmit={saveProfile} className="panel-polish elevate-soft space-y-5 rounded-2xl p-6">
            <h2 className="font-headline text-2xl font-bold">Profile Info</h2>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Full Name</label>
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="Your name" />
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Avatar URL</label>
              <input value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="https://..." />
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Country Code</label>
              <input value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase())} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="US" maxLength={2} />
            </div>
            <button type="submit" disabled={busy} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
              {busy ? "Saving..." : "Save Profile"}
            </button>
          </form>

          <form onSubmit={changePassword} className="panel-polish elevate-soft space-y-5 rounded-2xl p-6">
            <h2 className="font-headline text-2xl font-bold">Security</h2>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">New Password</label>
              <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" minLength={8} required />
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Confirm Password</label>
              <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" minLength={8} required />
            </div>
            <button type="submit" disabled={passwordBusy} className="rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
              {passwordBusy ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>

        <section className="panel-polish elevate-soft mt-8 rounded-2xl p-6">
          <h2 className="font-headline text-2xl font-bold">Subscription Settings</h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Plan: {subscription?.plan_type || "none"}
            {isDemoSubscription && subscription ? " (Demo)" : ""}
          </p>
          <p className="mt-1 text-sm text-on-surface-variant">Status: {statusLabel(subscription?.status)}</p>
          <p className="mt-1 text-sm text-on-surface-variant">Billing Source: {isDemoSubscription ? "Demo Seed" : "Stripe"}</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            Next Billing: {subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : "N/A"}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {isDemoSubscription ? (
              <>
                <button
                  type="button"
                  onClick={() => updateCancellation("cancel")}
                  disabled={busy || !subscription}
                  className="rounded-xl bg-error px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Cancel Subscription (Demo)
                </button>
                <button
                  type="button"
                  onClick={() => startStripeCheckout(subscription?.plan_type === "yearly" ? "yearly" : "monthly")}
                  disabled={busy}
                  className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Upgrade to Real Subscription
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={openBillingPortal} disabled={busy || !subscription?.stripe_customer_id} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                  Manage Subscription
                </button>
                {subscription?.cancel_at_period_end ? (
                  <button type="button" onClick={() => updateCancellation("resume")} disabled={busy} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                    Resume Renewal
                  </button>
                ) : (
                  <button type="button" onClick={() => updateCancellation("cancel")} disabled={busy || !subscription?.stripe_subscription_id} className="rounded-xl bg-error px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                    Cancel Subscription
                  </button>
                )}
              </>
            )}
          </div>
        </section>

        <section className="panel-polish elevate-soft mt-8 rounded-2xl p-6">
          <h2 className="font-headline text-2xl font-bold">Charity Preferences</h2>
          <form onSubmit={saveCharityPreference} className="mt-4 grid gap-3">
            <select value={selectedCharityId} onChange={(event) => setSelectedCharityId(event.target.value)} required className="h-12 rounded-xl bg-surface-container-low px-4 text-sm text-on-surface">
              {charities.length === 0 ? <option value="">No active charities</option> : null}
              {charities.map((charity) => (
                <option key={charity.id} value={charity.id}>{charity.name}</option>
              ))}
            </select>
            <input type="number" min="10" max="100" step="0.01" value={contributionPercent} onChange={(event) => setContributionPercent(event.target.value)} required className="h-12 rounded-xl bg-surface-container-low px-4 text-sm text-on-surface" />
            <p className="text-sm text-on-surface-variant">Current contribution: {Number(currentContributionPercent || 10).toFixed(2)}%</p>
            <p className="text-sm text-on-surface-variant">Next cycle contribution: {Number(nextContributionPercent || contributionPercent || 10).toFixed(2)}%</p>
            <button type="submit" disabled={preferenceBusy || charities.length === 0} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
              {preferenceBusy ? "Saving..." : "Update Charity Settings"}
            </button>
          </form>
        </section>

        <section className="panel-polish elevate-soft mt-8 rounded-2xl p-6">
          <h2 className="font-headline text-2xl font-bold">Impact Summary</h2>
          <p className="mt-2 text-sm text-on-surface-variant">This Month: {formatInrFromCents(Number(donationSummary.monthCents || 0))}</p>
          <p className="mt-1 text-sm text-on-surface-variant">Total: {formatInrFromCents(Number(donationSummary.totalCents || 0))}</p>
          <p className="mt-1 text-sm text-on-surface-variant">Last 3 Months: {formatInrFromCents(Number(donationSummary.threeMonthCents || 0))}</p>
          <p className="mt-1 text-sm text-on-surface-variant">Donation Count: {Number(donationSummary.donationCount || 0).toLocaleString()}</p>
        </section>

        {error ? <p className="mt-6 text-sm font-semibold text-red-700">{error}</p> : null}
        {message ? <p className="mt-2 text-sm font-semibold text-emerald-700">{message}</p> : null}
      </main>
    </>
  );
}
