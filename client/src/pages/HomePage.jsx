import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiPost } from "../lib/api";

export default function HomePage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [loadingPlan, setLoadingPlan] = useState("");
  const [error, setError] = useState("");

  async function subscribe(planType) {
    if (!session?.access_token) {
      navigate("/login", { state: { from: "/" } });
      return;
    }

    setError("");
    setLoadingPlan(planType);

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
      setLoadingPlan("");
    }
  }

  return (
    <section className="grid gap-8 rounded-3xl border border-black/5 bg-white/70 p-8 shadow-xl backdrop-blur md:grid-cols-2 md:p-12">
      <div>
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-(--sage)">
          Charity First Golf Platform
        </p>
        <h1 className="mb-4 text-4xl font-black leading-tight text-(--ink) md:text-6xl">
          Track scores. Fund causes. Win monthly draws.
        </h1>
        <p className="max-w-xl text-lg text-slate-700">
          Subscription-powered play with transparent charity impact and draw rewards.
        </p>

        <div className="mt-3 flex flex-wrap gap-3">
          <Link to="/charities" className="text-sm font-semibold text-(--ocean)">
            Explore charities
          </Link>
          <Link to="/dashboard" className="text-sm font-semibold text-(--sage)">
            Open subscriber dashboard
          </Link>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => subscribe("monthly")}
            disabled={Boolean(loadingPlan)}
            className="rounded-xl bg-(--ink) px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {loadingPlan === "monthly" ? "Loading..." : "Subscribe Monthly"}
          </button>
          <button
            type="button"
            onClick={() => subscribe("yearly")}
            disabled={Boolean(loadingPlan)}
            className="rounded-xl bg-(--gold) px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {loadingPlan === "yearly" ? "Loading..." : "Subscribe Yearly"}
          </button>
        </div>

        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl bg-(--paper) p-5">
          <p className="text-sm text-slate-500">Plans</p>
          <p className="mt-2 text-3xl font-bold text-(--ink)">Monthly + Yearly</p>
        </article>
        <article className="rounded-2xl bg-(--paper) p-5">
          <p className="text-sm text-slate-500">Scores</p>
          <p className="mt-2 text-3xl font-bold text-(--ink)">Latest 5</p>
        </article>
        <article className="rounded-2xl bg-(--paper) p-5">
          <p className="text-sm text-slate-500">Charity Minimum</p>
          <p className="mt-2 text-3xl font-bold text-(--ink)">10%</p>
        </article>
        <article className="rounded-2xl bg-(--paper) p-5">
          <p className="text-sm text-slate-500">Draw Tiers</p>
          <p className="mt-2 text-3xl font-bold text-(--ink)">5 / 4 / 3</p>
        </article>
      </div>
    </section>
  );
}
