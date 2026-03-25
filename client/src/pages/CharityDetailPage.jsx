import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";
import { formatInrFromCents } from "../lib/currency";

export default function CharityDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session, user } = useAuth();
  const [charity, setCharity] = useState(null);
  const [donations, setDonations] = useState([]);
  const [amount, setAmount] = useState("25");
  const [note, setNote] = useState("");
  const [currentContributionPercent, setCurrentContributionPercent] = useState(10);
  const [selectedCharityId, setSelectedCharityId] = useState("");
  const [savingPreference, setSavingPreference] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setError("");

    apiGet(`/api/charities/${id}`)
      .then((payload) => {
        setCharity(payload.charity || null);
      })
      .catch((err) => setError(err.message || "Failed to load charity"));
  }, [id]);

  useEffect(() => {
    const donationResult = String(searchParams.get("donation") || "").toLowerCase();

    if (donationResult === "success") {
      setMessage("Donation successful. Thank you for supporting this charity.");
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("donation");
        return next;
      });
    }

    if (donationResult === "cancel") {
      setMessage("Donation was canceled. You can try again anytime.");
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("donation");
        return next;
      });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!session?.access_token) {
      setDonations([]);
      return;
    }

    Promise.all([
      apiGet("/api/charities/donations/me", session.access_token),
      apiGet("/api/charities/preference/me", session.access_token),
    ])
      .then(([donationPayload, preferencePayload]) => {
        setDonations(donationPayload.items || []);

        const preference = preferencePayload.preference;
        if (preference?.charity_id) {
          setSelectedCharityId(preference.charity_id);
          setCurrentContributionPercent(Number(preference.current_contribution_percent ?? preference.contribution_percent ?? 10));
        }
      })
      .catch(() => {
        setDonations([]);
      });
  }, [session]);

  const relatedDonations = donations.filter((item) => item?.charities?.id === id);
  const upcomingEvents = Array.isArray(charity?.upcoming_events) ? charity.upcoming_events : [];

  function donationCountLabel() {
    if (relatedDonations.length > 0) {
      return `${relatedDonations.length} contributions tracked`;
    }

    if (!session?.access_token) {
      return "Login to view your giving history";
    }

    return "No contributions yet";
  }

  async function donate(event) {
    event.preventDefault();

    if (!session?.access_token) {
      setError("Please login to make an independent donation.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = await apiPost("/api/stripe/donation-checkout-session", session.access_token, {
        charityId: id,
        amount: Number(amount),
        note,
      });

      if (!payload.checkoutUrl) {
        throw new Error("Checkout URL missing");
      }

      window.location.href = payload.checkoutUrl;
    } catch (err) {
      setError(err.message || "Donation failed");
    } finally {
      setBusy(false);
    }
  }

  async function selectThisCharity() {
    if (!session?.access_token) {
      navigate("/login", { state: { from: `/charities/${id}` } });
      return;
    }

    setSavingPreference(true);
    setError("");
    setMessage("");

    try {
      const payload = await apiPost("/api/charities/preference", session.access_token, {
        charityId: id,
        contributionPercent: currentContributionPercent,
      });

      const updated = payload.preference;
      setSelectedCharityId(updated?.charity_id || id);
      setCurrentContributionPercent(Number(updated?.current_contribution_percent ?? updated?.contribution_percent ?? 10));
      setMessage(payload.message || "Charity selected for your impact contribution.");
    } catch (err) {
      setError(err.message || "Failed to select charity");
    } finally {
      setSavingPreference(false);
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
            {user ? (
              <>
                <Link to="/dashboard" className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary">
                  Dashboard
                </Link>
                <Link to="/draws" className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary">
                  Draws
                </Link>
              </>
            ) : null}
            <Link to="/charities" className="border-b-2 border-primary font-headline text-lg font-bold tracking-tight text-primary">
              Charity
            </Link>
            <Link to="/#impact" className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors duration-300 hover:text-primary">
              Impact
            </Link>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/profile" className="font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors hover:text-primary">
                Profile
              </Link>
            ) : (
              <Link to="/login" className="font-headline text-lg font-bold tracking-tight text-primary transition-colors hover:text-primary">
                Login
              </Link>
            )}
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-400 px-6 pb-20 pt-32 md:px-8">
        {!charity ? <p className="text-sm text-on-surface-variant">Loading charity profile...</p> : null}
        {error ? <p className="mb-4 text-sm font-semibold text-red-700">{error}</p> : null}
        {message ? <p className="mb-4 text-sm font-semibold text-emerald-700">{message}</p> : null}

        {charity ? (
          <>
            <section className="mb-20 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <article className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-8 shadow-[0_24px_52px_-32px_rgba(26,28,30,0.4)] lg:col-span-8 md:p-10">
                <span className="font-label text-xs font-bold uppercase tracking-[0.2em] text-tertiary">
                  {charity.is_featured ? "Featured Partner" : "Charity Profile"}
                </span>

                <h1 className="mt-4 font-headline text-4xl font-black tracking-tight text-on-surface md:text-5xl">
                  {charity.name}
                </h1>

                <p className="mt-3 text-sm font-semibold text-on-surface-variant">
                  {charity.location || "Location not specified"}
                </p>

                <p className="mt-6 max-w-3xl text-lg leading-relaxed text-on-surface-variant">
                  {charity.description || "No profile description yet."}
                </p>

                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={selectThisCharity}
                    disabled={savingPreference || selectedCharityId === id}
                    className="gradient-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.01] disabled:opacity-60"
                  >
                    {selectedCharityId === id ? "Selected Charity" : savingPreference ? "Saving..." : "Select This Charity"}
                  </button>

                  <Link
                    to="/charities"
                    className="inline-flex items-center gap-2 rounded-xl border border-[rgba(195,197,217,0.6)] px-5 py-3 text-sm font-bold text-on-surface transition-colors hover:border-primary hover:text-primary"
                  >
                    <span className="material-symbols-outlined text-base">arrow_back</span>
                    Back to Directory
                  </Link>

                  {charity.website_url ? (
                    <a
                      href={charity.website_url}
                      target="_blank"
                      rel="noreferrer"
                      className="gradient-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.01]"
                    >
                      Official Website
                      <span className="material-symbols-outlined text-base">open_in_new</span>
                    </a>
                  ) : null}
                </div>
              </article>

              <aside className="overflow-hidden rounded-xl bg-primary p-8 text-on-primary lg:col-span-4 md:p-10">
                <h2 className="font-headline text-2xl font-bold">Impact Snapshot</h2>
                <p className="mt-2 text-sm text-[rgba(223,227,255,0.94)]">Personal giving linked to this partner.</p>

                <div className="mt-8 space-y-5">
                  <div className="rounded-xl bg-white/10 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">Recent Total</p>
                    <p className="mt-1 font-headline text-3xl font-black">
                      {formatInrFromCents(relatedDonations.reduce((sum, item) => sum + Number(item.amount_cents || 0), 0))}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white/10 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">Contribution Status</p>
                    <p className="mt-1 text-sm font-semibold">{donationCountLabel()}</p>
                  </div>

                  <Link
                    to="/charities"
                    className="block rounded-xl border border-white/30 py-3 text-center font-headline text-sm font-bold transition-colors hover:bg-white/10"
                  >
                    Change Partner
                  </Link>
                </div>
              </aside>
            </section>

            <section className="mb-16 grid grid-cols-1 gap-8 md:grid-cols-12">
              <article className="rounded-xl bg-surface-container-low p-8 md:col-span-7 md:p-10">
                <h2 className="font-headline text-3xl font-bold text-on-surface">Independent Donation</h2>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Not tied to gameplay. Logged in users can donate directly.
                </p>

                <form onSubmit={donate} className="mt-8 grid gap-3">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="h-12 rounded-xl border border-[rgba(195,197,217,0.65)] bg-surface-container-lowest px-4 text-sm font-semibold text-on-surface"
                    placeholder="Amount (INR)"
                    required
                  />

                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="min-h-30 rounded-xl border border-[rgba(195,197,217,0.65)] bg-surface-container-lowest px-4 py-3 text-sm text-on-surface"
                    placeholder="Optional note"
                    rows={3}
                  />

                  <button
                    type="submit"
                    disabled={busy || !session?.access_token}
                    className="gradient-primary mt-2 rounded-xl px-5 py-3 font-headline text-base font-bold text-white transition-transform hover:scale-[1.01] disabled:opacity-60"
                  >
                    {!session?.access_token ? "Login to Donate" : busy ? "Redirecting..." : "Donate now"}
                  </button>
                </form>
              </article>

              <article className="rounded-xl bg-surface-container-lowest p-8 shadow-[0_24px_52px_-34px_rgba(26,28,30,0.35)] md:col-span-5 md:p-10">
                <h2 className="font-headline text-2xl font-bold text-on-surface">Your Recent Donations</h2>
                <p className="mt-1 text-sm text-on-surface-variant">History for this charity.</p>

                <ul className="mt-6 grid gap-3">
                  {relatedDonations.length === 0 ? (
                    <li className="rounded-xl bg-surface-container-low p-4 text-sm text-on-surface-variant">
                      No donations yet.
                    </li>
                  ) : (
                    relatedDonations.map((item) => (
                      <li key={item.id} className="rounded-xl bg-surface-container-low p-4">
                        <p className="font-headline text-xl font-bold text-on-surface">
                          {formatInrFromCents(Number(item.amount_cents || 0))}
                        </p>
                        <p className="text-xs text-on-surface-variant">{new Date(item.donated_at).toLocaleString()}</p>
                        {item.note ? <p className="mt-2 text-xs text-on-surface-variant">{item.note}</p> : null}
                      </li>
                    ))
                  )}
                </ul>
              </article>
            </section>

            <section className="mb-16 rounded-xl bg-surface-container-low p-8 md:p-10">
              <h2 className="font-headline text-3xl font-bold text-on-surface">Upcoming Events</h2>
              <p className="mt-2 text-sm text-on-surface-variant">Golf days, fundraisers, and verified partner activities.</p>

              <ul className="mt-6 grid gap-3">
                {upcomingEvents.length === 0 ? (
                  <li className="rounded-xl bg-surface-container-lowest p-4 text-sm text-on-surface-variant">No upcoming events published yet.</li>
                ) : (
                  upcomingEvents.map((event, index) => {
                    const title = String(event?.title || event?.name || event?.type || `Event ${index + 1}`);
                    const date = event?.date ? new Date(event.date).toLocaleDateString() : null;
                    const location = event?.location ? String(event.location) : null;

                    return (
                      <li key={`${title}-${index}`} className="rounded-xl bg-surface-container-lowest p-4">
                        <p className="font-semibold text-on-surface">{title}</p>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          {date ? `Date ${date}` : "Date TBD"}{location ? ` • ${location}` : ""}
                        </p>
                      </li>
                    );
                  })
                )}
              </ul>
            </section>
          </>
        ) : null}
      </main>

      <footer className="w-full bg-surface-container-low pb-10 pt-20">
        <div className="mx-auto flex w-full max-w-400 flex-col items-center gap-4 px-6 text-center md:px-8">
          <span className="font-headline text-lg font-bold text-on-surface">Fairway Impact</span>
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
          <p className="font-label text-[10px] text-[rgba(67,70,86,0.4)]">© 2026 Fairway Impact.</p>
        </div>
      </footer>
    </>
  );
}
