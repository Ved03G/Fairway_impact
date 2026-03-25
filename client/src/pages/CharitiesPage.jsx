import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import UserTopNav from "../components/UserTopNav";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";

export default function CharitiesPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const canAccessProfiles = Boolean(session?.access_token);
  const [searchParams, setSearchParams] = useSearchParams();
  const [charities, setCharities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedCause, setSelectedCause] = useState("all");
  const [selectedCharityId, setSelectedCharityId] = useState("");
  const [contributionPercent, setContributionPercent] = useState("25");
  const [currentContributionPercent, setCurrentContributionPercent] = useState("10");
  const [nextContributionPercent, setNextContributionPercent] = useState("10");
  const [preferenceAlert, setPreferenceAlert] = useState("");
  const [fallbackCharity, setFallbackCharity] = useState(null);
  const [savingPreference, setSavingPreference] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);
  const [isDraggingRail, setIsDraggingRail] = useState(false);
  const featuredRailRef = useRef(null);
  const railDraggingRef = useRef(false);
  const railHoverRef = useRef(false);
  const railStartXRef = useRef(0);
  const railStartScrollRef = useRef(0);

  const initialSearch = useMemo(() => searchParams.get("q") || "", [searchParams]);
  const [query, setQuery] = useState(initialSearch);

  useEffect(() => {
    apiGet("/api/charities")
      .then((payload) => {
        setCharities(payload.items || []);
        setError("");
      })
      .catch((err) => setError(err.message || "Failed to load charities"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setQuery(searchParams.get("q") || "");
  }, [searchParams]);

  useEffect(() => {
    const token = session?.access_token;

    if (!token) {
      return;
    }

    apiGet("/api/charities/preference/me", token)
      .then((payload) => {
        const preference = payload.preference;

        if (preference?.charity_id) {
          setSelectedCharityId(preference.charity_id);
        }

        setCurrentContributionPercent(String(preference?.current_contribution_percent ?? preference?.contribution_percent ?? 10));
        setNextContributionPercent(String(preference?.next_contribution_percent ?? preference?.contribution_percent ?? 10));
        setContributionPercent(String(preference?.next_contribution_percent ?? preference?.contribution_percent ?? 10));
        setFallbackCharity(preference?.fallback_charity || null);

        if (preference?.selected_charity_active === false) {
          const fallbackName = preference?.fallback_charity?.name ? ` Temporary allocation is routed to ${preference.fallback_charity.name}.` : "";
          setPreferenceAlert(`Your selected charity is inactive.${fallbackName} Please select a new active charity.`);
        } else {
          setPreferenceAlert("");
        }
      })
      .catch(() => {
        // Preference is optional on first login.
      });
  }, [session]);

  useEffect(() => {
    if (selectedCharityId || charities.length === 0) {
      return;
    }

    setSelectedCharityId(charities[0].id);
  }, [charities, selectedCharityId]);

  function inferCause(charity) {
    const text = `${charity.name || ""} ${charity.description || ""}`.toLowerCase();

    if (/tree|forest|ocean|climate|environment|reforest|solar|energy/.test(text)) {
      return "environment";
    }

    if (/youth|child|children|school|education|student|teen/.test(text)) {
      return "youth";
    }

    if (/health|medical|hospital|doctor|hunger|water|sanitation|nutrition/.test(text)) {
      return "health";
    }

    return "all";
  }

  const filteredCharities = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return charities.filter((charity) => {
      const haystack = `${charity.name || ""} ${charity.description || ""} ${charity.location || ""}`.toLowerCase();
      const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
      const cause = inferCause(charity);
      const matchesCause = selectedCause === "all" || cause === selectedCause;
      return matchesQuery && matchesCause;
    });
  }, [charities, query, selectedCause]);

  const featuredCharities = useMemo(() => {
    const featured = filteredCharities.filter((item) => item.is_featured);
    const remainder = filteredCharities.filter((item) => !item.is_featured);
    return [...featured, ...remainder].slice(0, 12);
  }, [filteredCharities]);

  const featuredRailCards = useMemo(
    () => (featuredCharities.length === 0 ? charities : featuredCharities).slice(0, 10),
    [charities, featuredCharities],
  );

  const marqueeCards = useMemo(() => {
    if (featuredRailCards.length === 0) {
      return [];
    }

    return [...featuredRailCards, ...featuredRailCards, ...featuredRailCards];
  }, [featuredRailCards]);

  function normalizeRailScroll(rail) {
    const loopWidth = rail.scrollWidth / 3;

    if (loopWidth <= 0) {
      return;
    }

    // Keep viewport around the center copy to support true bidirectional infinite drag.
    while (rail.scrollLeft < loopWidth * 0.5) {
      rail.scrollLeft += loopWidth;
    }

    while (rail.scrollLeft > loopWidth * 1.5) {
      rail.scrollLeft -= loopWidth;
    }
  }

  useEffect(() => {
    const rail = featuredRailRef.current;

    if (!rail || marqueeCards.length === 0) {
      return;
    }

    const loopWidth = rail.scrollWidth / 3;
    if (loopWidth > 0 && rail.scrollLeft === 0) {
      rail.scrollLeft = loopWidth;
    }

    let frameId = 0;
    let lastTimestamp = 0;

    const tick = (timestamp) => {
      if (railHoverRef.current || railDraggingRef.current) {
        lastTimestamp = timestamp;
        frameId = window.requestAnimationFrame(tick);
        return;
      }

      const deltaMs = lastTimestamp ? timestamp - lastTimestamp : 16;
      lastTimestamp = timestamp;

      normalizeRailScroll(rail);
      rail.scrollLeft += deltaMs * 0.04;
      normalizeRailScroll(rail);

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [marqueeCards]);

  function onRailMouseDown(event) {
    const rail = featuredRailRef.current;

    if (!rail) {
      return;
    }

    event.preventDefault();

    railDraggingRef.current = true;
    setIsDraggingRail(true);
    railStartXRef.current = event.pageX;
    railStartScrollRef.current = rail.scrollLeft;
  }

  function onRailMouseMove(event) {
    const rail = featuredRailRef.current;

    if (!rail || !railDraggingRef.current) {
      return;
    }

    const delta = event.pageX - railStartXRef.current;
    rail.scrollLeft = railStartScrollRef.current - delta;
    normalizeRailScroll(rail);
  }

  function onRailMouseUp() {
    railDraggingRef.current = false;
    setIsDraggingRail(false);
  }

  function onRailScroll() {
    const rail = featuredRailRef.current;

    if (!rail) {
      return;
    }

    normalizeRailScroll(rail);
  }

  const listedCharities = useMemo(() => filteredCharities.slice(0, visibleCount), [filteredCharities, visibleCount]);

  const currentCharity =
    filteredCharities.find((item) => item.id === selectedCharityId)
    || charities.find((item) => item.id === selectedCharityId)
    || filteredCharities[0]
    || fallbackCharity
    || charities[0]
    || null;

  const normalizedContribution = Math.min(100, Math.max(10, Number(contributionPercent || 10)));
  const currentNormalizedContribution = Math.min(100, Math.max(10, Number(currentContributionPercent || 10)));
  const nextCycleContribution = Math.min(100, Math.max(10, Number(nextContributionPercent || contributionPercent || 10)));

  async function persistPreference({ charityId, percent, silent = false }) {
    const token = session?.access_token;

    if (!token) {
      navigate("/login", { state: { from: "/charities" } });
      return;
    }

    setSavingPreference(true);
    setError("");

    if (!silent) {
      setMessage("");
    }

    try {
      const payload = await apiPost("/api/charities/preference", token, {
        charityId,
        contributionPercent: percent,
      });

      const updated = payload.preference;
      setSelectedCharityId(updated?.charity_id || charityId);
      setCurrentContributionPercent(String(updated?.current_contribution_percent ?? updated?.contribution_percent ?? percent));
      setNextContributionPercent(String(updated?.next_contribution_percent ?? updated?.contribution_percent ?? percent));
      setContributionPercent(String(updated?.next_contribution_percent ?? updated?.contribution_percent ?? percent));
      setFallbackCharity(updated?.fallback_charity || null);

      if (updated?.selected_charity_active === false) {
        const fallbackName = updated?.fallback_charity?.name ? ` Temporary allocation is routed to ${updated.fallback_charity.name}.` : "";
        setPreferenceAlert(`Your selected charity is inactive.${fallbackName} Please select a new active charity.`);
      } else {
        setPreferenceAlert("");
      }

      if (!silent) {
        setMessage(payload.message || "Your impact settings are updated.");
      }
    } catch (err) {
      setError(err.message || "Failed to save charity preference");
    } finally {
      setSavingPreference(false);
    }
  }

  function submitSearch(event) {
    event.preventDefault();

    if (query.trim()) {
      setSearchParams({ q: query.trim() });
    } else {
      setSearchParams({});
    }

    setVisibleCount(6);
  }

  function pickPartner(charityId) {
    setSelectedCharityId(charityId);
    setMessage("Selected partner. Save to apply this allocation.");
  }

  function saveSelection(event) {
    event.preventDefault();
    if (!selectedCharityId) {
      setError("Select a partner first");
      return;
    }

    persistPreference({
      charityId: selectedCharityId,
      percent: normalizedContribution,
    });
  }

  function causeLabel(charity) {
    const cause = inferCause(charity);
    if (cause === "all") {
      return "Community";
    }

    return cause.charAt(0).toUpperCase() + cause.slice(1);
  }

  function statusText(charity) {
    return charity.is_featured ? "Verified" : "Active";
  }

  const featuredFallbackImages = [
    "https://images.unsplash.com/photo-1464822759844-d150ad6d1d27?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&q=80",
  ];

  function featuredImageSrc(charity, index) {
    if (charity?.image_url) {
      const separator = charity.image_url.includes("?") ? "&" : "?";
      return `${charity.image_url}${separator}auto=format&fit=crop&w=1200&q=80`;
    }

    return featuredFallbackImages[index % featuredFallbackImages.length];
  }

  return (
    <>
      <UserTopNav active="charity" />

      <main className="mx-auto max-w-400 px-6 pb-20 pt-28 md:px-8 md:pt-32">
        <header className="mb-14 md:mb-20">
          <div className="max-w-3xl">
            <h1 className="font-headline text-4xl font-extrabold tracking-tight text-on-surface md:text-6xl">
              Choose Your <span className="text-primary italic">Legacy</span>
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-on-surface-variant md:mt-6 md:text-xl">
              We curate the world&apos;s most effective philanthropic organizations. Your game fuels their mission.
              Explore our directory and find the cause that moves you.
            </p>
          </div>

          <form onSubmit={submitSearch} className="mt-10 rounded-3xl bg-surface-container-low p-2 shadow-[0_24px_48px_-20px_rgba(26,28,30,0.18)] md:mt-12 md:rounded-full">
            <div className="flex flex-col gap-2 md:flex-row md:items-center">
              <div className="flex flex-1 items-center gap-3 px-4 md:px-6">
                <span className="material-symbols-outlined text-on-surface-variant">search</span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name or mission..."
                  className="h-12 w-full bg-transparent text-base text-on-surface placeholder:text-[rgba(67,70,86,0.65)] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 px-2 pb-2 md:pb-0">
                {["all", "environment", "youth", "health"].map((cause) => {
                  const active = selectedCause === cause;
                  return (
                    <button
                      key={cause}
                      type="button"
                      onClick={() => setSelectedCause(cause)}
                      className={`rounded-full px-4 py-2.5 text-xs font-semibold transition-colors md:px-5 md:py-3 md:text-sm ${
                        active ? "bg-surface-container-lowest text-on-surface" : "text-on-surface-variant hover:bg-surface-container-high"
                      }`}
                    >
                      {cause === "all" ? "All Causes" : cause.charAt(0).toUpperCase() + cause.slice(1)}
                    </button>
                  );
                })}

                <button
                  type="submit"
                  className="rounded-full border border-primary px-4 py-2.5 text-xs font-bold text-primary transition-colors hover:bg-[rgba(0,62,199,0.08)] md:px-5 md:py-3 md:text-sm"
                >
                  Search
                </button>
              </div>
            </div>
          </form>
        </header>

        <section className="mb-20 grid grid-cols-1 gap-6 lg:mb-24 lg:grid-cols-12 lg:gap-8">
          <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-6 shadow-[0_24px_52px_-32px_rgba(26,28,30,0.4)] lg:col-span-7 md:p-10">
            <div className="relative z-10 space-y-5">
              <span className="font-label text-xs font-bold uppercase tracking-[0.2em] text-tertiary">Current Selection</span>
              <h2 className="font-headline text-2xl font-bold md:text-4xl">{currentCharity?.name || "Select a Charity"}</h2>
              <p className="max-w-lg text-sm leading-relaxed text-on-surface-variant md:text-base">
                {currentCharity?.description || "Pick an organization and tune your impact allocation from 10% to 100%."}
              </p>
            </div>

            <div className="relative z-10 mt-10 space-y-4">
              <div className="flex items-end justify-between">
                <span className="font-label text-sm font-semibold text-on-surface-variant">Impact Allocation</span>
                <span className="font-headline text-3xl font-black text-primary md:text-4xl">{currentNormalizedContribution}%</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-surface-container-high">
                <div className="gradient-primary h-full rounded-full" style={{ width: `${currentNormalizedContribution}%` }} />
              </div>
              <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-[rgba(67,70,86,0.7)]">
                <span>Min (10%)</span>
                <span>Full Impact</span>
              </div>
              <p className="text-xs font-semibold text-on-surface-variant">
                Next cycle contribution {nextCycleContribution.toFixed(2)}% (applies next billing)
              </p>
            </div>

            <div className="pointer-events-none absolute right-0 top-0 hidden h-full w-40 md:block">
              <div className="h-full w-full -skew-x-12 bg-[rgba(232,232,234,0.85)]" />
            </div>
          </div>

          <div className="rounded-xl bg-primary p-6 text-on-primary lg:col-span-5 md:p-10">
            <h3 className="font-headline text-2xl font-bold md:text-3xl">Adjust Your Impact</h3>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-[rgba(223,227,255,0.95)] md:text-sm">
              Modify your contribution percentage to direct more fuel towards your chosen partner.
            </p>

            <form onSubmit={saveSelection} className="mt-8 space-y-3">
              <select
                value={selectedCharityId}
                onChange={(e) => setSelectedCharityId(e.target.value)}
                className="h-12 w-full rounded-xl border border-[rgba(255,255,255,0.2)] bg-white/95 px-4 text-sm font-semibold text-on-surface"
                required
              >
                {charities.length === 0 ? <option value="">No charities available</option> : null}
                {charities.map((charity) => (
                  <option key={charity.id} value={charity.id}>
                    {charity.name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="10"
                max="100"
                step="0.01"
                value={contributionPercent}
                onChange={(e) => setContributionPercent(e.target.value)}
                className="h-12 w-full rounded-xl border border-[rgba(255,255,255,0.2)] bg-white/95 px-4 text-sm font-semibold text-on-surface"
                placeholder="Contribution %"
                required
              />

              <button
                type="submit"
                disabled={savingPreference || charities.length === 0}
                className="w-full rounded-xl bg-white py-3.5 font-headline text-base font-bold text-primary transition-all hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60 md:py-4 md:text-lg"
              >
                {savingPreference ? "Saving..." : "Update Percentage"}
              </button>
            </form>

            <Link
              to="#directory"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById("directory")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="mt-3 block w-full rounded-xl border border-[rgba(255,255,255,0.2)] py-3.5 text-center font-headline text-base font-bold text-on-primary transition-colors hover:bg-white/10 md:py-4 md:text-lg"
            >
              Change Partner
            </Link>
          </div>
        </section>

        <section className="mb-20 md:mb-24">
          <div className="mb-10 flex items-center gap-4">
            <h2 className="font-headline text-4xl font-bold text-on-surface">Featured Partners</h2>
            <div className="hidden h-px flex-1 bg-[rgba(195,197,217,0.45)] md:block" />
            <p className="hidden font-label text-xs font-bold uppercase tracking-[0.2em] text-tertiary md:block">Curated Impact</p>
          </div>

          <div
            ref={featuredRailRef}
            className={`no-scrollbar overflow-x-auto overflow-y-visible px-1 pb-16 pt-4 md:pt-8 ${isDraggingRail ? "cursor-grabbing select-none" : "cursor-grab"}`}
            onMouseDown={onRailMouseDown}
            onMouseMove={onRailMouseMove}
            onMouseUp={onRailMouseUp}
            onMouseLeave={() => {
              railHoverRef.current = false;
              onRailMouseUp();
            }}
            onMouseEnter={() => {
              railHoverRef.current = true;
            }}
            onScroll={onRailScroll}
          >
            <div className="flex w-max gap-8 pr-4">
              {marqueeCards.map((charity, index) => {
                const sourceIndex = featuredRailCards.length === 0 ? 0 : index % featuredRailCards.length;

                return (
                <article
                  key={`${charity.id}-${index}`}
                  className={`group w-75 shrink-0 cursor-pointer transition-transform duration-500 sm:w-82.5 ${
                    sourceIndex % 2 === 0 ? "md:-translate-y-5" : "md:translate-y-10"
                  }`}
                >
                  <Link to={canAccessProfiles ? `/charities/${charity.id}` : "/login"} className="block overflow-hidden rounded-xl shadow-[0_24px_50px_-30px_rgba(26,28,30,0.45)] transition-transform duration-500 group-hover:-translate-y-1">
                    <div className="relative h-105">
                      <img
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                        alt={charity.name}
                        src={featuredImageSrc(charity, index)}
                        onError={(event) => {
                          const next = featuredFallbackImages[(index + 1) % featuredFallbackImages.length];
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = next;
                        }}
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-transparent" />
                      <div className="absolute bottom-6 left-6 right-6 text-white">
                        <span className="inline-block rounded-full bg-primary/85 px-3 py-1 text-[10px] font-bold uppercase tracking-widest">
                          {causeLabel(charity)}
                        </span>
                        <h3 className="mt-4 font-headline text-2xl font-bold">{charity.name}</h3>
                        <p className="mt-2 line-clamp-2 text-sm text-white/85">{charity.description || "Verified charity partner."}</p>
                        <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold">
                          {canAccessProfiles ? "View Profile" : "Login to View Profile"}
                          <span className="material-symbols-outlined text-base">arrow_forward</span>
                        </span>
                      </div>
                    </div>
                  </Link>
                </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="rounded-xl bg-surface-container-low p-6 md:p-12" id="directory">
          <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <span className="font-label text-xs font-bold uppercase tracking-[0.2em] text-tertiary">Directory</span>
              <h2 className="mt-3 font-headline text-4xl font-bold text-on-surface">All Active Partners</h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-on-surface-variant">Sort by:</span>
              <span className="inline-flex items-center gap-1 text-sm font-bold text-primary">
                Impact Potential
                <span className="material-symbols-outlined text-sm">expand_more</span>
              </span>
            </div>
          </div>

          {loading ? <p className="text-sm text-on-surface-variant">Loading charities...</p> : null}
          {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
          {message ? <p className="text-sm font-semibold text-emerald-700">{message}</p> : null}
          {preferenceAlert ? <p className="text-sm font-semibold text-amber-700">{preferenceAlert}</p> : null}

          <div className="space-y-4">
            {listedCharities.length === 0 && !loading ? (
              <div className="rounded-xl bg-surface-container-lowest p-6 text-sm text-on-surface-variant">No charities match your current filters.</div>
            ) : null}

            {listedCharities.map((charity) => {
              const isSelected = charity.id === selectedCharityId;

              return (
                <article key={charity.id} className="group flex flex-col gap-5 rounded-xl bg-surface-container-lowest p-4 transition-colors hover:bg-white md:flex-row md:items-center md:gap-8 md:p-6">
                  <div className="h-16 w-16 overflow-hidden rounded-full bg-[rgba(0,62,199,0.1)]">
                    {charity.image_url ? (
                      <img className="h-full w-full object-cover" src={charity.image_url} alt={charity.name} />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-black text-primary">
                        {charity.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="flex-1">
                    <h3 className="font-headline text-xl font-bold transition-colors group-hover:text-primary">{charity.name}</h3>
                    <p className="mt-1 text-sm text-on-surface-variant line-clamp-2">{charity.description || "No description provided."}</p>
                  </div>

                  <div className="flex flex-col gap-3 text-sm md:flex-row md:items-center md:gap-8">
                    <div className="hidden md:block">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[rgba(67,70,86,0.7)]">Impact Area</p>
                      <p className="mt-1 font-semibold text-on-surface">{causeLabel(charity)}</p>
                    </div>

                    <div className="hidden md:block">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[rgba(67,70,86,0.7)]">Status</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                        <span className="h-2 w-2 rounded-full bg-emerald-600" />
                        {statusText(charity)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => pickPartner(charity.id)}
                        className={`rounded-xl border px-5 py-2 text-sm font-semibold transition-colors ${
                          isSelected
                            ? "border-primary bg-[rgba(0,62,199,0.08)] text-primary"
                            : "border-[rgba(195,197,217,0.5)] text-on-surface hover:border-primary"
                        }`}
                      >
                        {isSelected ? "Selected" : "Select"}
                      </button>

                      <Link
                        to={canAccessProfiles ? `/charities/${charity.id}` : "/login"}
                        className="rounded-xl border border-[rgba(195,197,217,0.5)] px-5 py-2 text-sm font-semibold text-on-surface transition-colors hover:border-primary hover:text-primary"
                      >
                        {canAccessProfiles ? "View" : "Login"}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < filteredCharities.length ? (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 6)}
                className="group inline-flex items-center gap-3 text-on-surface-variant transition-colors hover:text-primary"
              >
                <span className="font-bold text-lg">Load More Partners</span>
                <span className="material-symbols-outlined transition-transform group-hover:translate-y-1">arrow_downward</span>
              </button>
            </div>
          ) : null}
        </section>
      </main>

      <footer className="w-full bg-surface-container-low pb-10 pt-20">
        <div className="mx-auto flex w-full max-w-400 flex-col items-center gap-4 px-6 text-center md:px-8">
          <span className="font-headline text-lg font-bold text-on-surface">Fairway Impact</span>
          <div className="flex flex-wrap justify-center gap-8">
            <a className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" href="#">
              Privacy Policy
            </a>
            <Link className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" to="/#impact">
              Impact Report
            </Link>
            <a className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" href="#">
              Terms of Service
            </a>
            <Link className="font-label text-xs uppercase tracking-wide text-on-surface-variant transition-colors hover:text-on-surface" to="/charities">
              Contact
            </Link>
          </div>
          <p className="font-label text-[10px] text-on-surface-variant">© 2026 Fairway Impact.</p>
        </div>
      </footer>
    </>
  );
}
