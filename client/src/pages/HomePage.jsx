import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";
import { formatInr, formatInrFromCents } from "../lib/currency";

export default function HomePage() {
  const navigate = useNavigate();
  const { session, user } = useAuth();
  const [loadingPlan, setLoadingPlan] = useState("");
  const [error, setError] = useState("");
  const [charities, setCharities] = useState([]);
  const [selectedPrizeTier, setSelectedPrizeTier] = useState(4);
  const [latestPublicDraw, setLatestPublicDraw] = useState(null);
  const [latestPublicPrizePool, setLatestPublicPrizePool] = useState(null);
  const [latestPublicWinners, setLatestPublicWinners] = useState([]);
  const [planPricing, setPlanPricing] = useState({
    monthly: null,
    yearly: null,
  });

  useEffect(() => {
    apiGet("/api/charities")
      .then((payload) => setCharities(payload.items || []))
      .catch(() => setCharities([]));
  }, []);

  useEffect(() => {
    apiGet("/api/draws/public/latest")
      .then((payload) => {
        setLatestPublicDraw(payload.draw || null);
        setLatestPublicPrizePool(payload.prizePool || null);
        setLatestPublicWinners(payload.winners || []);
      })
      .catch(() => {
        setLatestPublicDraw(null);
        setLatestPublicPrizePool(null);
        setLatestPublicWinners([]);
      });
  }, []);

  const socialProof = useMemo(() => {
    const winners = (latestPublicWinners || []).slice(0, 2).map((winner, index) => ({
      name: winner?.profiles?.full_name || `Member ${index + 1}`,
      role: winner?.match_tier ? `Tier ${winner.match_tier} Winner` : "Verified Member",
    }));

    if (winners.length === 2) {
      return winners;
    }

    if (winners.length === 1) {
      return [winners[0], { name: "Community Partner", role: "Verified Partner" }];
    }

    return [
      { name: "Verified Member", role: "Community Member" },
      { name: "Verified Partner", role: "Charity Partner" },
    ];
  }, [latestPublicWinners]);

  useEffect(() => {
    apiGet("/api/stripe/config")
      .then((payload) => {
        setPlanPricing({
          monthly: payload?.plans?.monthly || null,
          yearly: payload?.plans?.yearly || null,
        });
      })
      .catch(() => {
        setPlanPricing({ monthly: null, yearly: null });
      });
  }, []);

  const publicPoolCents = Number(latestPublicPrizePool?.subscription_pool_cents || 0);
  const publicJackpotCents = Number(latestPublicPrizePool?.tier_5_cents || 0) + Number(latestPublicPrizePool?.rollover_in_cents || 0);
  const monthlyPlanCents = Number(planPricing.monthly?.unitAmountCents || 0);
  const yearlyPlanCents = Number(planPricing.yearly?.unitAmountCents || 0);
  const monthlyPlanDisplay = monthlyPlanCents > 0
    ? formatInrFromCents(monthlyPlanCents, { maximumFractionDigits: 0 })
    : formatInr(20, { maximumFractionDigits: 0 });
  const yearlyPlanDisplay = yearlyPlanCents > 0
    ? formatInrFromCents(yearlyPlanCents, { maximumFractionDigits: 0 })
    : formatInr(180, { maximumFractionDigits: 0 });
  const savingsCents = monthlyPlanCents > 0 && yearlyPlanCents > 0
    ? Math.max((monthlyPlanCents * 12) - yearlyPlanCents, 0)
    : 0;

  const homepageCharities = useMemo(() => {
    const featured = charities.filter((item) => item.is_featured);
    const remainder = charities.filter((item) => !item.is_featured);
    return [...featured, ...remainder].slice(0, 3);
  }, [charities]);

  const homepageCharityFallbackImages = [
    "https://images.unsplash.com/photo-1509099836639-18ba1795216d?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1469571486292-b53601020f1f?auto=format&fit=crop&w=1200&q=80",
  ];

  function homepageCharityImage(charity, index) {
    if (charity?.image_url) {
      const separator = charity.image_url.includes("?") ? "&" : "?";
      return `${charity.image_url}${separator}auto=format&fit=crop&w=1200&q=80`;
    }

    return homepageCharityFallbackImages[index % homepageCharityFallbackImages.length];
  }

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
    <>
      <nav className="fixed top-0 z-50 w-full bg-[rgba(249,249,252,0.7)] shadow-xl shadow-black/5 backdrop-blur-md">
        <div className="mx-auto flex h-20 w-full max-w-400 items-center justify-between px-6 md:px-8">
          <Link to="/" className="transition-transform hover:scale-[1.01]">
            <BrandLogo compact />
          </Link>
          <div className="hidden items-center gap-8 md:flex">
            <a className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" href="#home">
              Home
            </a>
            <a className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" href="#impact">
              Impact
            </a>
            <a className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" href="#charity">
              Charities
            </a>
            <a className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary" href="#draws">
              Draws
            </a>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="font-headline text-lg font-bold tracking-tight text-primary">
                Dashboard
              </Link>
            ) : (
              <Link to="/login" className="font-headline text-lg font-bold tracking-tight text-primary">
                Login
              </Link>
            )}
          </div>
        </div>
      </nav>

      <main className="pt-20">
        <section className="relative flex min-h-230 items-center overflow-hidden px-6 py-20 md:px-8" id="home">
          <div className="absolute inset-0 -z-10">
            <img
              className="h-full w-full object-cover"
              alt="Diverse friends smiling in warm daylight"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuDdPMsPn-fxroKlrf-IX3MTBfJiklMzikkm74qLdjhQD8NXYNNsVUIMP671baDb4dnXhHtI1VxWxxNL7Fc8TMTVm2teWDVYRoL3eeUvxZSoA8memKfeaIUgXJ731g5Phd4cMmVz_w1BljR_wCtev-dc4lLu75z7of4iI7a9V5D_0F2Ov9TYsDPTFKOUXyeC0N_mvArDWj6dcw7XsgcwlP5IrtOlWNYQ3Og3RKR31tD6YLJbN42fCtN_4CEN2EhGmalKulKHT3pskyc"
            />
            <div className="absolute inset-0 bg-linear-to-r from-(--surface) via-[rgba(249,249,252,0.6)] to-transparent" />
          </div>

          <div className="max-w-4xl space-y-10">
            <div className="space-y-4">
              <span className="font-label text-sm font-bold uppercase tracking-[0.2em] text-tertiary">A New Paradigm of Play</span>
              <h1 className="font-headline text-6xl leading-[0.9] font-black tracking-tight text-on-surface md:text-8xl">
                Your Game.
                <br />
                Your Charity.
                <br />
                <span className="text-primary">Your Win.</span>
              </h1>
            </div>

            <p className="max-w-2xl text-xl font-medium leading-relaxed text-on-surface-variant md:text-2xl">
              We have redesigned the golf experience to center around collective impact. Every round you play fuels
              community change while entering you into high-stakes reward pools.
            </p>

            <div className="flex flex-col gap-4 pt-4 sm:flex-row">
              <a
                href="#subscriptions"
                className="gradient-primary rounded-full px-10 py-5 text-center font-headline text-lg font-bold text-on-primary shadow-lg shadow-[rgba(0,62,199,0.2)] transition-all hover:scale-105 active:scale-95"
              >
                Start Impacting
              </a>
              <a
                href="#impact"
                className="rounded-full border border-[rgba(195,197,217,0.3)] bg-[rgba(249,249,252,0.5)] px-10 py-5 text-center font-headline text-lg font-bold backdrop-blur-sm transition-colors hover:bg-(--surface-container-low)"
              >
                Learn More
              </a>
            </div>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
          </div>
        </section>

        <section className="bg-surface-container-low px-6 py-32 md:px-8" id="impact">
          <div className="mx-auto max-w-400">
            <div className="mb-20 space-y-4">
              <h2 className="font-headline text-5xl font-extrabold tracking-tight">The Modern Circle</h2>
              <p className="max-w-xl text-xl text-on-surface-variant">
                Transparent, efficient, and deeply rewarding. Here is how we redefine the score.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
              {[
                {
                  icon: "subscriptions",
                  step: "01",
                  title: "Subscription",
                  text: "Choose your impact tier. Your monthly contribution builds the foundation for social change.",
                },
                {
                  icon: "military_tech",
                  step: "02",
                  title: "Score",
                  text: "Log your rounds. Your performance on the course translates into impact points for your chosen cause.",
                },
                {
                  icon: "volunteer_activism",
                  step: "03",
                  title: "Charity",
                  text: "Watch the real-world results. We curate top-tier charities where every rupee is visible.",
                },
                {
                  icon: "emoji_events",
                  step: "04",
                  title: "Win",
                  text: "Enter monthly prize pools where impact members share in substantial rewards.",
                },
              ].map((item, idx) => (
                <div
                  key={item.step}
                  className={`flex flex-col justify-between rounded-xl bg-surface-container-lowest p-10 transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl hover:shadow-black/10 ${
                    idx % 2 === 1 ? "md:translate-y-8" : ""
                  }`}
                >
                  <div className="mb-12 flex h-16 w-16 items-center justify-center rounded-full bg-[rgba(0,62,199,0.1)]">
                    <span className="material-symbols-outlined text-3xl text-primary">{item.icon}</span>
                  </div>
                  <div className="space-y-4">
                    <span className="font-headline text-4xl font-black text-[rgba(0,62,199,0.2)]">{item.step}</span>
                    <h3 className="font-headline text-2xl font-bold">{item.title}</h3>
                    <p className="leading-relaxed text-on-surface-variant">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="overflow-hidden px-6 py-32 md:px-8" id="charity">
          <div className="mx-auto max-w-400">
            <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <span className="font-label text-sm font-bold uppercase tracking-[0.2em] text-primary">Charities</span>
                <h2 className="mt-3 font-headline text-5xl font-black tracking-tight">Charities</h2>
              </div>
              <p className="max-w-xl text-sm leading-relaxed text-on-surface-variant md:text-base">
                Scroll horizontally to preview active partners and open their full profile.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-7 pb-6 pt-1 md:grid-cols-2 xl:grid-cols-4">
              {homepageCharities.map((charity, index) => (
                <article
                  key={charity.id}
                  className="group overflow-hidden rounded-2xl border border-[rgba(195,197,217,0.55)] bg-surface-container-lowest shadow-[0_24px_54px_-36px_rgba(26,28,30,0.45)] transition-transform duration-300 hover:-translate-y-1"
                >
                  <div className="flex h-full flex-col">
                    <div className="relative h-56 overflow-hidden">
                      <img
                        src={homepageCharityImage(charity, index)}
                        alt={charity.name}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        onError={(event) => {
                          const next = homepageCharityFallbackImages[(index + 1) % homepageCharityFallbackImages.length];
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = next;
                        }}
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-black/40 via-transparent to-transparent" />
                    </div>
                    <div className="flex flex-1 flex-col space-y-4 p-6">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-tertiary">{charity.location || "Global"}</p>
                      <h3 className="font-headline text-2xl font-black leading-tight text-on-surface">{charity.name}</h3>
                      <p className="line-clamp-3 text-sm leading-relaxed text-on-surface-variant">
                        {charity.description || "Verified nonprofit partner supporting measurable impact."}
                      </p>
                      <Link
                        to={`/charities/${charity.id}`}
                        className="mt-auto inline-flex items-center justify-center gap-2 rounded-full border border-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider text-primary transition hover:bg-primary hover:text-on-primary"
                      >
                        View Profile
                        <span className="material-symbols-outlined text-base">arrow_forward</span>
                      </Link>
                    </div>
                  </div>
                </article>
              ))}

              <article className="flex flex-col justify-between rounded-2xl bg-on-surface p-8 text-white shadow-[0_32px_60px_-34px_rgba(15,20,25,0.65)]">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary-container">Directory Access</p>
                  <h3 className="mt-5 font-headline text-4xl font-black leading-tight">Explore Every Charity</h3>
                  <p className="mt-4 text-sm text-white/80">
                    Browse the full directory, set your preferred charity, and personalize your contribution path.
                  </p>
                </div>
                <Link
                  to={user ? "/charities" : "/login"}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-black uppercase tracking-wider text-on-primary transition hover:brightness-110"
                >
                  {user ? "Explore All Charities" : "Login to Explore All"}
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </Link>
              </article>
            </div>
          </div>
        </section>

        <section className="bg-surface-container-low px-6 py-32 md:px-8" id="draws">
          <div className="mx-auto max-w-400">
            <div className="mx-auto mb-20 max-w-3xl space-y-6 text-center">
              <h2 className="font-headline text-5xl font-black">The Impact Prize Pool</h2>
              <p className="text-lg font-medium leading-relaxed text-on-surface-variant">
                Our draw mechanics are transparent. Every eligible member joins monthly draws, and rewards are split by
                3/4/5 number matches with rollover support.
              </p>
              <p className="text-sm font-bold text-primary">
                {publicPoolCents > 0
                  ? `This month pool ${formatInrFromCents(publicPoolCents, { maximumFractionDigits: 0 })} • Jackpot ${formatInrFromCents(publicJackpotCents, { maximumFractionDigits: 0 })}`
                  : "Prize pool updates after first published draw"}
              </p>
              {Number(latestPublicPrizePool?.rollover_out_cents || 0) > 0 ? (
                <p className="text-xs font-semibold text-tertiary">
                  No 5-match winner last draw. Rollover carried: {formatInrFromCents(Number(latestPublicPrizePool.rollover_out_cents || 0), { maximumFractionDigits: 0 })}
                </p>
              ) : null}
              {latestPublicDraw?.draw_month ? (
                <p className="text-xs text-on-surface-variant">
                  Latest published draw: {new Date(latestPublicDraw.draw_month).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {[
                {
                  tier: 3,
                  level: "Level 01",
                  icon: "stars",
                  title: "3-Number Match",
                  text: "High-probability tier with consistent value returns.",
                  footer: "Automatic Entry",
                },
                {
                  tier: 4,
                  level: "Level 02",
                  icon: "award_star",
                  title: "4-Number Match",
                  text: "Premium rewards with stronger payouts and impact multiplier.",
                  footer: "Impact Multiplier Applied",
                },
                {
                  tier: 5,
                  level: "Level 03",
                  icon: "diamond",
                  title: "5-Number Match",
                  text: "Life-changing tier with rollover-backed top prizes.",
                  footer: "The Ultimate Reward",
                },
              ].map((card) => {
                const active = selectedPrizeTier === card.tier;

                return (
                  <button
                    key={card.tier}
                    type="button"
                    onClick={() => setSelectedPrizeTier(card.tier)}
                    className={`rounded-xl p-1 text-left transition-all duration-300 hover:-translate-y-2 ${
                      active
                        ? "gradient-primary shadow-2xl shadow-[rgba(0,62,199,0.2)]"
                        : "bg-surface-container-lowest"
                    }`}
                    aria-pressed={active}
                  >
                    <div className={`h-full rounded-[0.625rem] p-10 ${active ? "bg-surface-container-lowest" : ""}`}>
                      <div className="space-y-6">
                        <div className="flex items-start justify-between">
                          <span
                            className={`rounded-full px-4 py-1 text-xs font-bold uppercase tracking-wider ${
                              active
                                ? "bg-primary-fixed text-primary"
                                : "bg-surface-container-high"
                            }`}
                          >
                            {card.level}
                          </span>
                          <span
                            className={`material-symbols-outlined ${
                              active
                                ? "text-primary"
                                : card.tier === 5
                                  ? "text-tertiary"
                                  : "text-primary-fixed-dim"
                            }`}
                          >
                            {card.icon}
                          </span>
                        </div>
                        <h3 className="font-headline text-3xl font-black">{card.title}</h3>
                        <p className="text-on-surface-variant">{card.text}</p>
                        <div className="pt-4">
                          <span className="font-headline font-bold text-primary">{card.footer}</span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="px-6 py-32 md:px-8" id="subscriptions">
          <div className="mx-auto max-w-4xl">
            <div className="mb-16 text-center">
              <h2 className="mb-4 font-headline text-5xl font-black">Choose Your Path</h2>
              <p className="text-on-surface-variant">
                Secure your place in the movement. Subscription starts your draw participation and impact tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <div className="space-y-8 rounded-xl bg-surface-container-low p-10 transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl hover:shadow-black/10">
                <div className="space-y-2">
                  <h3 className="font-headline text-2xl font-bold">Monthly Impact</h3>
                  <div className="flex items-baseline gap-1">
                    <span className="font-headline text-5xl font-black text-on-surface">{monthlyPlanDisplay}</span>
                    <span className="font-bold text-on-surface-variant">/mo</span>
                  </div>
                </div>
                <ul className="space-y-4">
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-xl text-primary">check_circle</span>
                    <span className="font-medium text-on-surface-variant">Monthly Prize Entry</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-xl text-primary">check_circle</span>
                    <span className="font-medium text-on-surface-variant">Impact Dashboard</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-xl text-primary">check_circle</span>
                    <span className="font-medium text-on-surface-variant">Score Tracking and Points</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => subscribe("monthly")}
                  disabled={Boolean(loadingPlan)}
                  className="w-full rounded-full border border-primary py-4 font-headline font-bold text-primary transition-all hover:bg-primary hover:text-on-primary disabled:opacity-60"
                >
                  {loadingPlan === "monthly" ? "Loading..." : "Select Plan"}
                </button>
              </div>

              <div className="relative space-y-8 overflow-hidden rounded-xl bg-on-surface p-10 transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl hover:shadow-[rgba(0,62,199,0.24)]">
                {savingsCents > 0 ? (
                  <div className="absolute right-6 top-6 rounded-full bg-primary px-3 py-1 text-[10px] font-black uppercase tracking-tight text-on-primary">
                    Save {formatInrFromCents(savingsCents, { maximumFractionDigits: 0 })}
                  </div>
                ) : null}
                <div className="space-y-2">
                  <h3 className="font-headline text-2xl font-bold text-white">Annual Legacy</h3>
                  <div className="flex items-baseline gap-1 text-white">
                    <span className="font-headline text-5xl font-black">{yearlyPlanDisplay}</span>
                    <span className="font-bold text-slate-400">/yr</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-300">Same features as monthly, billed yearly for better value.</p>
                </div>
                <ul className="space-y-4 text-slate-300">
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-xl text-primary-container">check_circle</span>
                    <span className="font-medium">All Monthly Benefits</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-xl text-primary-container">check_circle</span>
                    <span className="font-medium">Lower Effective Monthly Cost</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-xl text-primary-container">check_circle</span>
                    <span className="font-medium">Single Annual Billing</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => subscribe("yearly")}
                  disabled={Boolean(loadingPlan)}
                  className="gradient-primary w-full rounded-full py-4 font-headline font-bold text-on-primary shadow-xl shadow-[rgba(0,62,199,0.2)] transition-all hover:scale-[1.02] disabled:opacity-60"
                >
                  {loadingPlan === "yearly" ? "Loading..." : "Select Plan"}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden bg-surface-container-low px-6 py-32 md:px-8">
          <div className="mx-auto max-w-400">
            <h2 className="mb-20 text-center font-headline text-5xl font-black">Voice of the Movement</h2>
            <div className="flex flex-col gap-8 md:flex-row">
              <div className="relative flex-1 space-y-8 rounded-xl bg-surface-container-lowest p-12 transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl hover:shadow-black/10">
                <span className="material-symbols-outlined absolute right-8 top-8 text-6xl text-[rgba(0,62,199,0.1)]">format_quote</span>
                <p className="text-2xl font-medium leading-relaxed italic text-on-surface">
                  Finally, a platform that aligns the game with a purpose that matters.
                </p>
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 overflow-hidden rounded-full">
                    <img
                      className="h-full w-full object-cover"
                      alt="Member portrait"
                      src="https://lh3.googleusercontent.com/aida-public/AB6AXuDYAFqEIXxxFjnIi5D7nRDOAWdKPPEDDEmaNjN5FhPow0PW7xOEdm716OJlh5VLwUkNkZ6QZUPQnG3IkweBQgfC2qUvglclCvXM4vIfABYstvOTwXbYDYbEVtDlIZfxGhdZ4xmRx3sGc_K0ZDievL7-OoKPbn0ozeo5ZTCTUbVQ4UoYokEO-mvPt2YrKEkucjqdadxfz8_GIDBf7zPeyyaWyLvPA8Paxfq3QJbh8Xynkdd4K7f6dCJ_mVMJd9RIgffV66OPw9Tpy6k"
                    />
                  </div>
                  <div>
                    <p className="font-headline font-bold">{socialProof[0].name}</p>
                    <p className="text-sm text-on-surface-variant">{socialProof[0].role}</p>
                  </div>
                </div>
              </div>

              <div className="relative flex-1 space-y-8 rounded-xl bg-surface-container-lowest p-12 transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl hover:shadow-black/10">
                <span className="material-symbols-outlined absolute right-8 top-8 text-6xl text-[rgba(0,62,199,0.1)]">format_quote</span>
                <p className="text-2xl font-medium leading-relaxed italic text-on-surface">
                  The transparency is unmatched. This is a partnership between players and charities doing real work.
                </p>
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 overflow-hidden rounded-full">
                    <img
                      className="h-full w-full object-cover"
                      alt="Charity partner portrait"
                      src="https://lh3.googleusercontent.com/aida-public/AB6AXuCwmb76RuheNguy113Tk9AA3ed6PMNOA4YYQ9fkV_pc2pDYYU1baSzja343j4ZyNPBmQQpbqaMwUCNq1NelE0q8N7F5jMOUOxWgkahqnJ-8aVTN6OjuGYQIHKA_xjPxe9892bhuHxWsfWkLmFzH5SgsMPafHmpp5aPHzpP2YqntrzeI1okwthufEANTx8kIu_CFg_OXcjqbV9W7QM4heXiOa1UeWbGQSbnSmZ0tAHqek_p5PtkP9DUKjftGFsnAkpezsAjxgwd1Ssk"
                    />
                  </div>
                  <div>
                    <p className="font-headline font-bold">{socialProof[1].name}</p>
                    <p className="text-sm text-on-surface-variant">{socialProof[1].role}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden bg-surface px-6 py-40 text-center md:px-8">
          <div className="relative z-10 mx-auto max-w-4xl space-y-12">
            <h2 className="font-headline text-6xl font-black leading-none tracking-tight text-on-surface md:text-8xl">
              Join the <span className="text-primary">Movement.</span>
            </h2>
            <p className="mx-auto max-w-2xl text-2xl text-on-surface-variant">
              Your next round could change a life. Start your journey with Fairway Impact today.
            </p>
            <div className="pt-8">
              <a
                href="#subscriptions"
                className="gradient-primary rounded-full px-16 py-6 font-headline text-2xl font-black text-on-primary shadow-2xl shadow-[rgba(0,62,199,0.3)] transition-all hover:scale-105 active:scale-95"
              >
                Start Impacting
              </a>
            </div>
          </div>
          <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[rgba(0,62,199,0.05)] blur-3xl" />
          <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[rgba(140,47,0,0.05)] blur-3xl" />
        </section>
      </main>

      <footer className="w-full bg-surface-container-low pb-10 pt-20">
        <div className="mx-auto flex w-full max-w-400 flex-col items-center gap-8 px-6 md:px-8">
          <div className="font-headline text-xl font-bold text-on-surface">Fairway Impact</div>
          <nav className="flex flex-wrap justify-center gap-8">
            <a className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" href="#">
              Privacy Policy
            </a>
            <a className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" href="#impact">
              Impact Report
            </a>
            <a className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" href="#">
              Terms of Service
            </a>
            <Link className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" to="/charities">
              Contact
            </Link>
          </nav>
          <div className="mt-10 w-full border-t border-[rgba(195,197,217,0.1)] pt-10 text-center">
            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
              © 2026 Fairway Impact.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
