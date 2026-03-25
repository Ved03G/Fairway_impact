import { useEffect, useState } from "react";
import UserTopNav from "../components/UserTopNav";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPatch, apiPost } from "../lib/api";
import { assertSupabaseClient } from "../lib/supabase";

export default function ProfilePage() {
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("subscriber");
  const [createdAt, setCreatedAt] = useState("");
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [countryCode, setCountryCode] = useState("");

  const [subscription, setSubscription] = useState(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }

    Promise.all([
      apiGet("/api/auth/me", session.access_token),
      apiGet("/api/subscriptions/me", session.access_token),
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
  }, [session]);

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

  return (
    <>
      <UserTopNav />
      <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-10 pt-32 md:px-8">
        <header className="mb-8">
          <h1 className="font-headline text-4xl font-black tracking-tight text-on-surface">Profile</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Manage your account, security, and preferences in one place.</p>
        </header>

        <section className="mb-8 grid gap-4 md:grid-cols-3">
          <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Email</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">{email || "-"}</p>
          </article>
          <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Role</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">{role}</p>
          </article>
          <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Member Since</p>
            <p className="mt-2 text-sm font-semibold text-on-surface">
              {createdAt ? new Date(createdAt).toLocaleDateString() : "-"}
            </p>
          </article>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <form onSubmit={saveProfile} className="space-y-5 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <h2 className="font-headline text-2xl font-bold">Identity</h2>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Full Name</label>
              <input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className="w-full rounded-xl bg-surface-container-low px-4 py-3"
                placeholder="Your name"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Avatar URL</label>
              <input
                value={avatarUrl}
                onChange={(event) => setAvatarUrl(event.target.value)}
                className="w-full rounded-xl bg-surface-container-low px-4 py-3"
                placeholder="https://..."
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Country Code</label>
              <input
                value={countryCode}
                onChange={(event) => setCountryCode(event.target.value.toUpperCase())}
                className="w-full rounded-xl bg-surface-container-low px-4 py-3"
                placeholder="US"
                maxLength={2}
              />
            </div>

            <button type="submit" disabled={busy} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
              {busy ? "Saving..." : "Save Profile"}
            </button>
          </form>

          <div className="space-y-8">
            <form onSubmit={changePassword} className="space-y-5 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
              <h2 className="font-headline text-2xl font-bold">Change Password</h2>
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="w-full rounded-xl bg-surface-container-low px-4 py-3"
                  minLength={8}
                  required
                />
              </div>
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Confirm Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full rounded-xl bg-surface-container-low px-4 py-3"
                  minLength={8}
                  required
                />
              </div>
              <button type="submit" disabled={passwordBusy} className="rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
                {passwordBusy ? "Updating..." : "Update Password"}
              </button>
            </form>
          </div>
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
    </>
  );
}
