import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signOut, useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";
import { assertSupabaseClient } from "../lib/supabase";

const DEFAULT_POOL_CENTS = 24850000;

function formatMoney(cents) {
  return `$${(Number(cents || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function toMonthLabel(value) {
  if (!value) {
    return "TBD";
  }

  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "2-digit" }).toUpperCase();
}

function getCountdown(targetDate, nowMs) {
  const diff = Math.max(0, targetDate.getTime() - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);

  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    mins: String(mins).padStart(2, "0"),
  };
}

function winnerImage(index) {
  const images = [
    "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1508341591423-4347099e1f19?auto=format&fit=crop&w=900&q=80",
  ];

  return images[index % images.length];
}

export default function DrawsPage() {
  const navigate = useNavigate();
  const { session, user, isAdmin } = useAuth();
  const [subscription, setSubscription] = useState(null);
  const [drawSummary, setDrawSummary] = useState(null);
  const [latestPublicDraw, setLatestPublicDraw] = useState(null);
  const [latestPublicWinners, setLatestPublicWinners] = useState([]);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [proofFiles, setProofFiles] = useState({});
  const [proofBusyId, setProofBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const token = session?.access_token;

    if (!token) {
      return;
    }

    setLoading(true);

    Promise.all([
      apiGet("/api/auth/me", token),
      apiGet("/api/subscriptions/me", token),
      apiGet("/api/draws/me", token),
      apiGet("/api/draws/public/latest"),
    ])
      .then(([, subscriptionPayload, drawsPayload, publicPayload]) => {
        setSubscription(subscriptionPayload.subscription || null);
        setDrawSummary(drawsPayload || null);
        setLatestPublicDraw(publicPayload.draw || null);
        setLatestPublicWinners(publicPayload.winners || []);
        setError("");
      })
      .catch((err) => {
        setError(err.message || "Failed to load draw data");
      })
      .finally(() => setLoading(false));
  }, [session]);

  const upcomingDrawDate = useMemo(() => {
    const fromApi = drawSummary?.participation?.upcomingDraw?.draw_month;

    if (fromApi) {
      return new Date(fromApi);
    }

    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }, [drawSummary]);

  const countdown = getCountdown(upcomingDrawDate, nowMs);

  const totalImpactPoolCents = useMemo(() => {
    const publicWinnerPool = (latestPublicWinners || []).reduce((sum, winner) => sum + Number(winner.prize_cents || 0), 0);
    return Math.max(DEFAULT_POOL_CENTS, publicWinnerPool);
  }, [latestPublicWinners]);

  const tiers = useMemo(() => {
    const tier5 = Math.round(totalImpactPoolCents * 0.6);
    const tier4 = Math.round(totalImpactPoolCents * 0.14);
    const tier3 = Math.round(totalImpactPoolCents * 0.05);

    return [
      {
        id: "tier5",
        label: "Tier 01 • 5 Match",
        amountCents: tier5,
        badge: "Rollover Active",
        note: "Jackpot grows daily",
        progress: "w-3/4",
        description: "The ultimate curation of luxury. Match all 5 sequence numbers to claim the master pool.",
      },
      {
        id: "tier4",
        label: "Tier 02 • 4 Match",
        amountCents: tier4,
        badge: "Guaranteed",
        note: "",
        progress: "w-1/2",
        description: "High-tier equipment and travel rewards. Match 4 out of 5 to unlock professional experiences.",
      },
      {
        id: "tier3",
        label: "Tier 03 • 3 Match",
        amountCents: tier3,
        badge: "Fixed Pool",
        note: "",
        progress: "w-1/4",
        description: "Entry-level luxury. Exclusive apparel and partner benefits for 3 correct sequence matches.",
      },
    ];
  }, [totalImpactPoolCents]);

  const winningsByDrawId = useMemo(() => {
    const map = new Map();

    (drawSummary?.winnings?.items || []).forEach((item) => {
      const key = String(item.draw_id || "");
      const current = map.get(key) || 0;
      map.set(key, current + Number(item.prize_cents || 0));
    });

    return map;
  }, [drawSummary]);

  const archiveRows = useMemo(() => {
    const rows = (drawSummary?.entries || []).map((entry, index) => {
      const date = entry.draws?.draw_month;
      const month = toMonthLabel(date);
      const drawNumber = 100 + index + 1;
      const generated = winningsByDrawId.get(String(entry.draw_id || "")) || 0;
      const numbers = latestPublicDraw?.drawn_numbers || [8, 14, 22, 31, 45];

      return {
        id: `${entry.draw_id || "d"}-${index}`,
        month,
        day: date ? String(new Date(date).getDate()).padStart(2, "0") : "--",
        drawNumber,
        generated,
        numbers,
      };
    });

    if (rows.length > 0) {
      return rows;
    }

    return [
      {
        id: "fallback-1",
        month: "OCT",
        day: "24",
        drawNumber: 104,
        generated: 4280000,
        numbers: [8, 14, 22, 31, 45],
      },
      {
        id: "fallback-2",
        month: "SEP",
        day: "12",
        drawNumber: 103,
        generated: 3815000,
        numbers: [3, 19, 27, 33, 49],
      },
    ];
  }, [drawSummary, latestPublicDraw, winningsByDrawId]);

  const filteredArchiveRows = useMemo(() => {
    const term = archiveSearch.trim().toLowerCase();

    if (!term) {
      return archiveRows;
    }

    return archiveRows.filter((row) => {
      return `${row.month} ${row.day} ${row.drawNumber}`.toLowerCase().includes(term);
    });
  }, [archiveRows, archiveSearch]);

  const winnersWall = useMemo(() => {
    const rows = latestPublicWinners.map((winner, index) => {
      const name = winner.profiles?.full_name || `Winner ${index + 1}`;
      const location = "Verified Member";

      return {
        id: winner.id || `${name}-${index}`,
        name,
        location,
        tier: winner.match_tier,
      };
    });

    if (rows.length > 0) {
      return rows.slice(0, 8);
    }

    return [
      { id: "w-1", name: "Marcus Chen", location: "California, USA", tier: 5 },
      { id: "w-2", name: "Sarah Jenkins", location: "London, UK", tier: 4 },
      { id: "w-3", name: "David Vance", location: "Sydney, AU", tier: 4 },
      { id: "w-4", name: "Elena Rossi", location: "Milan, IT", tier: 3 },
      { id: "w-5", name: "Tom Abernathy", location: "Texas, USA", tier: 3 },
    ];
  }, [latestPublicWinners]);

  const uploadableWins = useMemo(
    () => (drawSummary?.winnings?.items || []).filter((item) => !item.proof_access_url),
    [drawSummary],
  );

  async function enterDraw() {
    const isActive = subscription?.status === "active";

    if (!isActive) {
      setMessage("Activate your subscription to participate in the monthly draw.");
      navigate("/dashboard");
      return;
    }

    setMessage("You are automatically entered in active draw cycles. Keep logging scores to boost impact.");
  }

  function sanitizeFileName(fileName) {
    return String(fileName || "proof")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 100);
  }

  async function uploadProof(winnerId) {
    if (!session?.access_token) {
      return;
    }

    const file = proofFiles[winnerId];
    const allowedMimeTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

    if (!file) {
      setError("Please select a proof file before upload");
      return;
    }

    if (!allowedMimeTypes.includes(file.type)) {
      setError("Allowed file types: PNG, JPG, WEBP, PDF");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be 5MB or less");
      return;
    }

    setProofBusyId(winnerId);
    setError("");

    try {
      const client = assertSupabaseClient();
      const safeName = sanitizeFileName(file.name);
      const objectPath = `${user.id}/${winnerId}/${Date.now()}-${safeName}`;

      const { error: uploadError } = await client.storage.from("winner-proofs").upload(objectPath, file, {
        upsert: false,
        contentType: file.type || undefined,
      });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      await apiPost(`/api/draws/winners/${winnerId}/proof`, session.access_token, { proofPath: objectPath });
      const refreshed = await apiGet("/api/draws/me", session.access_token);
      setDrawSummary(refreshed || null);
      setProofFiles((prev) => {
        const next = { ...prev };
        delete next[winnerId];
        return next;
      });
      setMessage("Proof uploaded successfully.");
    } catch (err) {
      setError(err.message || "Proof upload failed");
    } finally {
      setProofBusyId("");
    }
  }

  return (
    <>
      <nav className="fixed top-0 z-50 w-full bg-[rgba(249,249,252,0.7)] shadow-xl shadow-black/5 backdrop-blur-md">
        <div className="mx-auto flex h-20 w-full max-w-400 items-center justify-between px-6 md:px-8">
          <Link to="/" className="font-headline text-2xl font-black tracking-tight text-on-surface">
            Editorial Impact
          </Link>
          <div className="hidden items-center gap-8 md:flex">
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors hover:text-primary" to="/dashboard">
              Dashboard
            </Link>
            <span className="border-b-2 border-primary font-headline text-lg font-bold tracking-tight text-primary">Draws</span>
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors hover:text-primary" to="/charities">
              Charity
            </Link>
            <Link className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors hover:text-primary" to="/#impact">
              Impact
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link to={isAdmin ? "/admin/profile" : "/profile"} className="rounded-full px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-surface-container-low">
              Profile
            </Link>
            <Link to={isAdmin ? "/admin/settings" : "/settings"} className="rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface">
              Settings
            </Link>
            <button type="button" onClick={signOut} className="rounded-full bg-error px-4 py-2 text-sm font-semibold text-white">
              Logout
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto mt-20 max-w-400 space-y-20 px-6 pb-20 md:px-8">
        <section className="relative overflow-hidden py-16">
          <div className="absolute inset-0 z-0 opacity-20">
            <img
              className="h-full w-full object-cover grayscale"
              alt="Golf course"
              src="https://images.unsplash.com/photo-1593111774240-d529f12cf4bb?auto=format&fit=crop&w=1600&q=80"
            />
            <div className="absolute inset-0 bg-linear-to-b from-transparent via-surface to-surface" />
          </div>

          <div className="relative z-10 flex flex-col items-center text-center">
            <span className="mb-4 font-label text-xs font-bold uppercase tracking-[0.2em] text-tertiary">
              Upcoming Monthly Impact Draw
            </span>
            <h1 className="mb-8 font-headline text-6xl font-black tracking-tight text-on-surface md:text-8xl">
              The Curated <span className="text-primary">Major</span>
            </h1>

            <div className="mb-12 flex items-center gap-4 md:gap-8">
              {[
                { label: "Days", value: countdown.days },
                { label: "Hours", value: countdown.hours },
                { label: "Mins", value: countdown.mins },
              ].map((item, index) => (
                <div key={item.label} className="flex items-center gap-4 md:gap-8">
                  <div className="flex flex-col items-center rounded-4xl bg-surface-container-lowest px-6 py-8 shadow-xl shadow-black/5 md:px-10 md:py-10">
                    <span className="font-headline text-5xl font-black text-primary md:text-7xl">{item.value}</span>
                    <span className="mt-2 font-label text-xs font-bold uppercase tracking-widest text-on-surface-variant">{item.label}</span>
                  </div>
                  {index < 2 ? <span className="font-headline text-4xl font-black text-[rgba(115,118,136,0.6)]">:</span> : null}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={enterDraw}
              className="gradient-primary rounded-xl px-12 py-5 font-body text-lg font-bold text-white shadow-2xl shadow-[rgba(0,62,199,0.3)] transition-transform hover:scale-105 active:scale-95"
            >
              Enter This Draw
            </button>
          </div>
        </section>

        <section>
          <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <h2 className="font-headline text-4xl font-extrabold tracking-tight">Reward Tiers</h2>
              <p className="mt-2 text-on-surface-variant">Transparency in every swing. Current pool status.</p>
            </div>
            <div className="text-right">
              <span className="block font-label text-sm font-bold uppercase tracking-widest text-tertiary">Total Impact Pool</span>
              <span className="font-headline text-4xl font-black text-on-surface">{formatMoney(totalImpactPoolCents)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {tiers.map((tier, index) => (
              <article key={tier.id} className="rounded-4xl border border-white bg-surface-container-lowest p-8 shadow-xl shadow-black/5 transition-transform hover:-translate-y-2">
                <div className="flex items-start justify-between">
                  <span className={`font-label text-xs font-bold uppercase tracking-[0.2em] ${index === 0 ? "text-primary" : "text-on-surface-variant"}`}>
                    {tier.label}
                  </span>
                  {index === 0 ? <span className="material-symbols-outlined text-3xl text-primary/30">workspace_premium</span> : null}
                </div>
                <h3 className="mt-4 font-headline text-4xl font-black">{formatMoney(tier.amountCents)}</h3>
                <div className="mb-8 mt-4 flex items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase ${index === 0 ? "bg-[rgba(255,219,206,1)] text-[rgba(55,14,0,1)]" : "bg-primary-fixed text-[rgba(0,20,82,1)]"}`}>
                    {tier.badge}
                  </span>
                  {tier.note ? <span className="text-xs text-on-surface-variant">{tier.note}</span> : null}
                </div>
                <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-low">
                  <div className={`gradient-primary h-full ${tier.progress}`} />
                </div>
                <p className="text-sm leading-relaxed text-on-surface-variant">{tier.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <article className="relative flex flex-col justify-between overflow-hidden rounded-4xl bg-primary p-10 text-white lg:col-span-4">
            <div className="absolute -bottom-20 -right-20 opacity-10">
              <span className="material-symbols-outlined text-[240px]" style={{ fontVariationSettings: '"FILL" 1' }}>
                calculate
              </span>
            </div>
            <div className="relative z-10">
              <h2 className="mb-6 font-headline text-4xl font-black leading-tight">How It&apos;s Calculated.</h2>
              <div className="space-y-5">
                <div className="flex gap-3">
                  <span className="material-symbols-outlined text-primary-fixed">shuffle</span>
                  <p className="text-sm leading-relaxed text-[rgba(223,227,255,0.95)]">
                    <strong>Algorithmic Integrity:</strong> Our draws use a verifiable random function (VRF) to ensure absolute fairness.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span className="material-symbols-outlined text-primary-fixed">verified_user</span>
                  <p className="text-sm leading-relaxed text-[rgba(223,227,255,0.95)]">
                    <strong>Human Curation:</strong> Winning sequences are cross-referenced with verified philanthropic activity milestones.
                  </p>
                </div>
              </div>
            </div>
            <a className="relative z-10 mt-10 inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest transition-all hover:gap-4" href="#">
              View Whitepaper
              <span className="material-symbols-outlined">arrow_right_alt</span>
            </a>
          </article>

          <article className="rounded-4xl bg-surface-container-low p-8 lg:col-span-8 md:p-10">
            <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <h2 className="font-headline text-3xl font-extrabold tracking-tight">Archive</h2>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant text-xl">search</span>
                <input
                  value={archiveSearch}
                  onChange={(event) => setArchiveSearch(event.target.value)}
                  className="w-full rounded-full border-0 bg-surface-container-lowest py-3 pl-12 pr-6 text-sm focus:ring-2 focus:ring-primary md:w-72"
                  placeholder="Search draw date..."
                  type="text"
                />
              </div>
            </div>

            <div className="space-y-4">
              {filteredArchiveRows.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-surface-container-lowest p-5 transition-shadow hover:shadow-lg">
                  <div className="flex items-center gap-5">
                    <div className="flex h-16 w-16 flex-col items-center justify-center rounded-xl bg-surface-container-low">
                      <span className="font-headline text-lg font-bold leading-none">{row.day}</span>
                      <span className="font-label text-[10px] font-bold uppercase text-on-surface-variant">{row.month}</span>
                    </div>
                    <div>
                      <span className="font-label text-xs font-bold uppercase text-primary">Draw #{row.drawNumber}</span>
                      <div className="mt-1 flex gap-2">
                        {row.numbers.slice(0, 5).map((number, idx) => (
                          <span key={`${row.id}-${idx}`} className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-headline font-bold text-white">
                            {String(number).padStart(2, "0")}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-bold uppercase text-on-surface-variant">Impact Generated</span>
                    <span className="font-headline text-xl font-bold text-tertiary">{formatMoney(row.generated)}</span>
                  </div>
                  <span className="material-symbols-outlined text-[rgba(115,118,136,0.85)]">description</span>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section>
          <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-headline text-4xl font-extrabold tracking-tight">Winners Wall</h2>
              <p className="mt-2 text-on-surface-variant">Celebrating the souls behind the impact.</p>
            </div>
            <a
              href="#proof-upload"
              className="inline-flex items-center gap-3 rounded-full bg-surface-container-high px-8 py-4 text-sm font-bold text-on-surface transition-colors hover:bg-[rgba(226,226,229,1)]"
            >
              <span className="material-symbols-outlined">cloud_upload</span>
              Upload Proof of Win
            </a>
          </div>

          <div className="grid grid-cols-2 gap-6 md:grid-cols-4 lg:grid-cols-5">
            {winnersWall.map((winner, index) => (
              <article key={winner.id} className="group relative aspect-4/5 overflow-hidden rounded-3xl shadow-lg transition-transform hover:scale-[1.02]">
                <img
                  alt={winner.name}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                  src={winnerImage(index)}
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute bottom-0 left-0 p-5 text-white">
                  <span className="font-label text-[10px] font-bold uppercase tracking-widest text-primary-fixed">
                    {winner.tier >= 5 ? "Major Winner" : `Tier 0${winner.tier} Winner`}
                  </span>
                  <h4 className="font-headline text-lg font-bold">{winner.name}</h4>
                  <p className="text-[10px] opacity-70">{winner.location}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="proof-upload" className="space-y-4 rounded-4xl bg-surface-container-low p-8 md:p-10">
          <h3 className="font-headline text-2xl font-bold">My Proof Uploads</h3>
          {(uploadableWins || []).length === 0 ? (
            <p className="text-sm text-on-surface-variant">No pending wins require proof upload right now.</p>
          ) : (
            <div className="space-y-3">
              {uploadableWins.map((winner) => (
                <div key={winner.id} className="rounded-xl bg-surface-container-lowest p-4">
                  <p className="text-xs font-bold">Match {winner.match_tier} • Prize {formatMoney(winner.prize_cents)}</p>
                  <p className="text-[10px] text-on-surface-variant">
                    Verification {winner.verification_status} | Payout {winner.payout_status}
                  </p>
                  <div className="mt-3 grid gap-2 md:grid-cols-[1fr_auto]">
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf"
                      onChange={(event) =>
                        setProofFiles((prev) => ({
                          ...prev,
                          [winner.id]: event.target.files?.[0] || null,
                        }))
                      }
                      className="rounded-lg bg-surface-container-low p-2 text-xs file:mr-2 file:rounded file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => uploadProof(winner.id)}
                      disabled={proofBusyId === winner.id || !proofFiles[winner.id]}
                      className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {proofBusyId === winner.id ? "Uploading..." : "Upload Proof"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {loading ? <p className="text-sm text-on-surface-variant">Loading draws data...</p> : null}
        {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
        {message ? <p className="text-sm font-semibold text-emerald-700">{message}</p> : null}
      </main>

      <footer className="w-full bg-surface-container-low pb-10 pt-20">
        <div className="mx-auto flex w-full max-w-400 flex-col items-center gap-4 px-6 text-center md:px-8">
          <span className="font-headline text-lg font-bold text-on-surface">Editorial Impact</span>
          <p className="font-label text-xs uppercase tracking-wide text-[rgba(67,70,86,0.6)]">© 2026 Editorial Impact. The Philanthropic Curator.</p>
          <div className="flex flex-wrap justify-center gap-8">
            <a className="font-label text-xs uppercase tracking-wide text-[rgba(67,70,86,0.6)] transition-colors hover:text-on-surface" href="#">
              Privacy Policy
            </a>
            <Link className="font-label text-xs uppercase tracking-wide text-[rgba(67,70,86,0.6)] transition-colors hover:text-on-surface" to="/#impact">
              Impact Report
            </Link>
            <a className="font-label text-xs uppercase tracking-wide text-[rgba(67,70,86,0.6)] transition-colors hover:text-on-surface" href="#">
              Terms of Service
            </a>
            <Link className="font-label text-xs uppercase tracking-wide text-[rgba(67,70,86,0.6)] transition-colors hover:text-on-surface" to="/charities">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
