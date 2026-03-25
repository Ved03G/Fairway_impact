import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { signInWithPassword, signUpWithPassword, useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasSupabase, user } = useAuth();
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const nextRoute = useMemo(() => location.state?.from || "/dashboard", [location.state]);

  useEffect(() => {
    if (user) {
      navigate(nextRoute, { replace: true });
    }
  }, [navigate, nextRoute, user]);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      if (mode === "signin") {
        await signInWithPassword({ email, password });
      } else {
        await signUpWithPassword({ email, password });
      }

      navigate(nextRoute, { replace: true });
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-md rounded-2xl border border-black/10 bg-white/70 p-6">
      <h1 className="text-3xl font-black text-(--ink)">{mode === "signin" ? "Welcome back" : "Create account"}</h1>
      <p className="mt-2 text-sm text-slate-600">
        Use your Supabase auth credentials to access subscriber features.
      </p>

      {location.state?.from === "/admin" || location.state?.denied === "admin" ? (
        <p className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
          Admin access is restricted to emails configured in server ADMIN_EMAILS. Sign in with an authorized admin account.
        </p>
      ) : null}

      {!hasSupabase && (
        <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-800">
          Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.
        </p>
      )}

      <form onSubmit={onSubmit} className="mt-6 grid gap-3">
        <input
          type="email"
          required
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-xl border border-black/10 px-4 py-2"
        />
        <input
          type="password"
          required
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-xl border border-black/10 px-4 py-2"
        />

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        <button
          type="submit"
          disabled={busy || !hasSupabase}
          className="rounded-xl bg-(--ink) px-4 py-2 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Please wait..." : mode === "signin" ? "Sign in" : "Sign up"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setMode((current) => (current === "signin" ? "signup" : "signin"))}
        className="mt-4 text-sm font-semibold text-(--ocean)"
      >
        {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
      </button>
    </section>
  );
}
