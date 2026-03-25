import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { signOut, useAuth } from "../context/AuthContext";
import { apiGet, apiPatch } from "../lib/api";

export default function ProfilePage() {
  const { session, isAdmin } = useAuth();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("subscriber");
  const [createdAt, setCreatedAt] = useState("");
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }

    apiGet("/api/auth/me", session.access_token)
      .then((payload) => {
        setEmail(payload.user?.email || "");
        setRole(payload.profile?.role || "subscriber");
        setCreatedAt(payload.profile?.created_at || "");
        setFullName(payload.profile?.full_name || payload.user?.metadata?.full_name || "");
        setAvatarUrl(payload.profile?.avatar_url || "");
        setCountryCode(payload.profile?.country_code || "");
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

  const homePath = isAdmin ? "/admin" : "/dashboard";
  const settingsPath = isAdmin ? "/admin/settings" : "/settings";

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-10 md:px-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-4xl font-black tracking-tight text-on-surface">Profile</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Manage your account identity and public details.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={homePath} className="rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface">
            Back
          </Link>
          <Link to={settingsPath} className="rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface">
            Settings
          </Link>
          <button type="button" onClick={signOut} className="rounded-full bg-error px-4 py-2 text-sm font-semibold text-white">
            Logout
          </button>
        </div>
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

      <form onSubmit={saveProfile} className="space-y-5 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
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

        {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
        {message ? <p className="text-sm font-semibold text-emerald-700">{message}</p> : null}

        <button type="submit" disabled={busy} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </main>
  );
}
