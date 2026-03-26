import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import { signInWithPassword, signOut, signUpWithPassword, useAuth } from "../context/AuthContext";
import { apiGet } from "../lib/api";
import { formatInrFromCents } from "../lib/currency";
import { assertSupabaseClient } from "../lib/supabase";

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasSupabase, user, isAdmin, adminLoading } = useAuth();
  const [mode, setMode] = useState("signin");
  const [accessMode, setAccessMode] = useState(() => {
    if (location.state?.from === "/admin" || location.state?.denied === "admin") {
      return "admin";
    }

    return "customer";
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [charityOptions, setCharityOptions] = useState([]);
  const [signupCharityId, setSignupCharityId] = useState("");
  const [signupContributionPercent, setSignupContributionPercent] = useState("10");
  const [suppressAutoRedirect, setSuppressAutoRedirect] = useState(false);
  const roleValidationInProgressRef = useRef(false);
  const [publicStats, setPublicStats] = useState({
    charityCount: 0,
    winnerCount: 0,
    latestDrawMonth: "",
    latestPrizeCents: 0,
  });

  const nextRoute = useMemo(() => {
    if (location.state?.from) {
      return location.state.from;
    }

    if (mode === "signup") {
      return "/dashboard";
    }

    return accessMode === "admin" ? "/admin" : "/dashboard";
  }, [accessMode, location.state, mode]);

  async function hasAdminAccess(token) {
    if (!token) {
      return false;
    }

    try {
      const response = await fetch(`${apiBaseUrl}/api/auth/admin/ping`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  async function ensureBackendAvailable() {
    try {
      const response = await fetch(`${apiBaseUrl}/api/health`, {
        method: "GET",
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  const getNonAdminRoute = useCallback(() => {
    if (location.state?.from && location.state.from !== "/admin") {
      return location.state.from;
    }

    return "/dashboard";
  }, [location.state]);

  useEffect(() => {
    if (suppressAutoRedirect || roleValidationInProgressRef.current || busy || !user || adminLoading) {
      return;
    }

    // Admin users should never be sent to subscriber dashboard.
    const existingUserRoute = isAdmin ? "/admin" : getNonAdminRoute();
    navigate(existingUserRoute, { replace: true });
  }, [adminLoading, busy, getNonAdminRoute, isAdmin, navigate, suppressAutoRedirect, user]);

  useEffect(() => {
    if (!user) {
      roleValidationInProgressRef.current = false;
    }
  }, [user]);

  useEffect(() => {
    if (mode === "signup" && accessMode !== "customer") {
      setAccessMode("customer");
    }
  }, [accessMode, mode]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      apiGet("/api/charities"),
      apiGet("/api/draws/public/latest"),
    ])
      .then(([charitiesPayload, drawsPayload]) => {
        if (cancelled) {
          return;
        }

        const winners = drawsPayload?.winners || [];
        const charityItems = charitiesPayload?.items || [];
        setPublicStats({
          charityCount: Number(charitiesPayload?.count || 0),
          winnerCount: winners.length,
          latestDrawMonth: drawsPayload?.draw?.draw_month || "",
          latestPrizeCents: winners.reduce((sum, item) => sum + Number(item.prize_cents || 0), 0),
        });
        setCharityOptions(charityItems);
        if (charityItems.length > 0) {
          setSignupCharityId((current) => current || charityItems[0].id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPublicStats((current) => ({ ...current }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    setSuppressAutoRedirect(true);

    try {
      const backendReady = await ensureBackendAvailable();

      if (!backendReady) {
        throw new Error("Backend service is unavailable. Please try again in a moment.");
      }

      if (mode === "signin") {
        roleValidationInProgressRef.current = true;
        const authData = await signInWithPassword({ email, password });
        const token = authData?.session?.access_token;
        const adminUser = await hasAdminAccess(token);

        if (accessMode === "admin") {
          if (!adminUser) {
            await signOut();
            setError("This account does not have admin access. Use Customer mode instead.");
            return;
          }

          roleValidationInProgressRef.current = false;
          navigate("/admin", { replace: true });
          return;
        }

        if (adminUser) {
          await signOut();
          setError("This account has admin access. Please use Admin mode to sign in.");
          roleValidationInProgressRef.current = false;
          return;
        }

        roleValidationInProgressRef.current = false;
        navigate(getNonAdminRoute(), { replace: true });
        return;
      } else {
        const contribution = Number(signupContributionPercent);

        if (!signupCharityId) {
          throw new Error("Please select a charity during signup.");
        }

        if (!Number.isFinite(contribution) || contribution < 10 || contribution > 100) {
          throw new Error("Contribution must be between 10 and 100.");
        }

        window.localStorage.setItem("pendingCharityPreference", JSON.stringify({
          charityId: signupCharityId,
          contributionPercent: contribution,
        }));

        await signUpWithPassword({ email, password });

        try {
          const client = assertSupabaseClient();
          const { data } = await client.auth.getSession();
          const token = data?.session?.access_token;

          if (token) {
            await fetch(`${apiBaseUrl}/api/charities/preference`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                charityId: signupCharityId,
                contributionPercent: contribution,
              }),
            });
            window.localStorage.removeItem("pendingCharityPreference");
          }
        } catch {
          // Pending preference remains in localStorage and is applied after first authenticated load.
        }
      }

      navigate(nextRoute, { replace: true });
    } catch (err) {
      roleValidationInProgressRef.current = false;
      setError(err.message || "Authentication failed");
    } finally {
      setBusy(false);
      setSuppressAutoRedirect(false);
    }
  }

  const showAuthenticatedNav = Boolean(user) && !busy && !roleValidationInProgressRef.current;

  return (
    <main className="min-h-screen bg-[#f3f4f7]">
      <nav className="fixed top-0 z-50 w-full bg-[rgba(249,249,252,0.7)] shadow-xl shadow-black/5 backdrop-blur-md">
        <div className="mx-auto flex h-20 w-full max-w-400 items-center justify-between px-6 md:px-8">
          <Link to="/" className="transition-transform hover:scale-[1.01]">
            <BrandLogo compact />
          </Link>
          <div className="hidden items-center gap-8 md:flex">
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" to="/#home">
              Home
            </Link>
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" to="/#impact">
              Impact
            </Link>
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" to="/#charity">
              Charities
            </Link>
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" to="/#draws">
              Draws
            </Link>
          </div>
          <div className="flex items-center gap-3">
            {showAuthenticatedNav ? (
              <Link to={isAdmin ? "/admin" : "/dashboard"} className="font-headline text-lg font-bold tracking-tight text-primary">
                Dashboard
              </Link>
            ) : (
              <span className="font-headline text-lg font-bold tracking-tight text-primary">Login</span>
            )}
          </div>
        </div>
      </nav>

      <section className="mx-auto grid min-h-screen w-full max-w-7xl pt-20 md:grid-cols-2">
        <article className="relative hidden overflow-hidden bg-[linear-gradient(140deg,#0E4BD9_0%,#0A3EB8_45%,#0A36A0_100%)] p-14 text-white md:flex md:flex-col md:justify-between">
          <img
            src="https://images.unsplash.com/photo-1593111774240-d529f12cf4bb?auto=format&fit=crop&w=1400&q=80"
            alt="Golf and charity community"
            className="absolute inset-0 h-full w-full object-cover opacity-20"
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18)_0%,transparent_45%)]" />

          <div className="relative z-10 space-y-8">
            <BrandLogo light />

            <div className="space-y-5">
              <h1 className="max-w-lg font-headline text-7xl font-black leading-[0.95] tracking-tight">
                Transforming Play into Impact.
              </h1>
              <p className="max-w-lg text-xl leading-relaxed text-white/90">
                Join a premium ecosystem where every round funds verified charities and monthly prize draws.
              </p>
            </div>

            <div className="max-w-md rounded-2xl bg-white/18 p-5 shadow-xl backdrop-blur-sm">
              <p className="text-lg font-black">Live Platform Snapshot</p>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-white/70">Active Charities</p>
                  <p className="text-xl font-black">{publicStats.charityCount}</p>
                </div>
                <div>
                  <p className="text-white/70">Latest Winners</p>
                  <p className="text-xl font-black">{publicStats.winnerCount}</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-white/80">
                {publicStats.latestDrawMonth
                  ? `Latest draw: ${new Date(publicStats.latestDrawMonth).toLocaleDateString(undefined, { month: "long", year: "numeric" })}`
                  : "Latest draw: upcoming"}
              </p>
              <p className="text-sm text-white/80">
                Prize value: {formatInrFromCents(Number(publicStats.latestPrizeCents || 0), { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>

          <p className="relative z-10 text-xs uppercase tracking-wider text-white/70">2026 Fairway Impact</p>
        </article>

        <article className="flex items-center justify-center px-6 py-10 md:px-14">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl shadow-black/5 md:p-9">
            <h2 className="font-headline text-5xl font-black tracking-tight text-[#151822]">Welcome to the Impact.</h2>

            <div className="mt-5 grid grid-cols-2 rounded-xl bg-[#edf0f6] p-1">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                  mode === "signin" ? "bg-[#1451de] text-white" : "text-[#4e566d]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                  mode === "signup" ? "bg-[#1451de] text-white" : "text-[#4e566d]"
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === "signin" ? (
              <div className="mt-4 rounded-xl bg-[#f4f6fb] p-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#66708a]">Login Mode</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAccessMode("customer")}
                    className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-widest transition ${
                      accessMode === "customer" ? "bg-white text-[#1451de] shadow" : "text-[#5f6780]"
                    }`}
                  >
                    Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessMode("admin")}
                    className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-widest transition ${
                      accessMode === "admin" ? "bg-white text-[#1451de] shadow" : "text-[#5f6780]"
                    }`}
                  >
                    Admin
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3 rounded-xl bg-[#f4f6fb] p-3 text-xs font-semibold text-[#5f6780]">
                <p>Create Account is for customer access only.</p>
                <div className="grid gap-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#66708a]">Select Charity</label>
                  <select
                    value={signupCharityId}
                    onChange={(event) => setSignupCharityId(event.target.value)}
                    className="w-full rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#1a2033]"
                    required={mode === "signup"}
                  >
                    {charityOptions.length === 0 ? <option value="">No charities available</option> : null}
                    {charityOptions.map((charity) => (
                      <option key={charity.id} value={charity.id}>{charity.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#66708a]">Contribution % (min 10)</label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    step="0.01"
                    value={signupContributionPercent}
                    onChange={(event) => setSignupContributionPercent(event.target.value)}
                    className="w-full rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#1a2033]"
                    required={mode === "signup"}
                  />
                </div>
              </div>
            )}

            <article className="mt-5 rounded-xl bg-[#f7f8fb] p-4 md:hidden">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#66708a]">Live Platform Snapshot</p>
              <div className="mt-2 grid grid-cols-2 gap-3 text-sm text-[#1a2033]">
                <div>
                  <p className="text-[#66708a]">Charities</p>
                  <p className="text-lg font-black">{publicStats.charityCount}</p>
                </div>
                <div>
                  <p className="text-[#66708a]">Winners</p>
                  <p className="text-lg font-black">{publicStats.winnerCount}</p>
                </div>
              </div>
            </article>

            {/* {location.state?.from === "/admin" || location.state?.denied === "admin" ? (
              <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
                Admin access is restricted. Sign in with an authorized admin account.
              </p>
            ) : null} */}

            {!hasSupabase ? (
              <p className="mb-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-800">
                Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.
              </p>
            ) : null}

            <form onSubmit={onSubmit} className="mt-5 grid gap-4">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-[#66708a]">Email</label>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl bg-[#f2f4f8] px-4 py-3 text-[#1a2033]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-[#66708a]">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl bg-[#f2f4f8] px-4 py-3 pr-12 text-[#1a2033]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6f7891] hover:bg-black/5"
                  >
                    <span className="material-symbols-outlined text-base">
                      {showPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>

              {error ? <p className="text-sm font-semibold text-red-600">{error}</p> : null}

              <button
                type="submit"
                disabled={busy || !hasSupabase}
                className="rounded-xl bg-[#1451de] px-5 py-3 text-base font-black text-white disabled:opacity-50"
              >
                {busy ? "Please wait..." : mode === "signin" ? `Enter as ${accessMode}` : "Create customer account"}
              </button>
            </form>

            <p className="mt-6 text-xs text-[#7a8298]">
              By continuing, you agree to Fairway Impact terms and privacy standards.
            </p>
          </div>
        </article>
      </section>
    </main>
  );
}
