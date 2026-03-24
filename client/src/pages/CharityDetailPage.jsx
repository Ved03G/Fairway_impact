import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";

export default function CharityDetailPage() {
  const { id } = useParams();
  const { session } = useAuth();
  const [charity, setCharity] = useState(null);
  const [donations, setDonations] = useState([]);
  const [amount, setAmount] = useState("25");
  const [note, setNote] = useState("");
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
    if (!session?.access_token) {
      setDonations([]);
      return;
    }

    apiGet("/api/charities/donations/me", session.access_token)
      .then((payload) => {
        setDonations(payload.items || []);
      })
      .catch(() => {
        setDonations([]);
      });
  }, [session]);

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
      const payload = await apiPost(`/api/charities/${id}/donate`, session.access_token, {
        amount: Number(amount),
        note,
      });

      setMessage(payload.message || "Donation saved");
      setAmount("25");
      setNote("");

      const donationList = await apiGet("/api/charities/donations/me", session.access_token);
      setDonations(donationList.items || []);
    } catch (err) {
      setError(err.message || "Donation failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-4">
      {!charity ? <p className="text-sm text-slate-600">Loading charity profile...</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {charity ? (
        <>
          <article className="rounded-2xl border border-black/10 bg-white/70 p-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-(--sage)">
              {charity.is_featured ? "Featured Charity" : "Charity Profile"}
            </p>
            <h1 className="mt-2 text-3xl font-black text-(--ink)">{charity.name}</h1>
            <p className="mt-2 text-slate-600">{charity.location || "Location not specified"}</p>
            <p className="mt-4 text-slate-700">{charity.description || "No profile description yet."}</p>
            {charity.website_url ? (
              <a
                href={charity.website_url}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-block text-sm font-semibold text-(--ocean)"
              >
                Visit official website
              </a>
            ) : null}
          </article>

          <article className="rounded-2xl border border-black/10 bg-white/70 p-6">
            <h2 className="text-xl font-bold text-(--ink)">Independent Donation</h2>
            <p className="mt-1 text-sm text-slate-600">Not tied to gameplay. Logged in users can donate directly.</p>

            <form onSubmit={donate} className="mt-4 grid gap-3">
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="rounded-xl border border-black/10 px-3 py-2"
                placeholder="Amount (USD)"
                required
              />
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded-xl border border-black/10 px-3 py-2"
                placeholder="Optional note"
                rows={3}
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-(--gold) px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Saving..." : "Donate now"}
              </button>
            </form>

            {message ? <p className="mt-2 text-sm text-emerald-700">{message}</p> : null}
          </article>

          <article className="rounded-2xl border border-black/10 bg-white/70 p-6">
            <h2 className="text-xl font-bold text-(--ink)">Your Recent Donations</h2>
            <ul className="mt-3 grid gap-2">
              {donations.length === 0 ? (
                <li className="text-sm text-slate-600">No donations yet.</li>
              ) : (
                donations.map((item) => (
                  <li key={item.id} className="rounded-xl bg-(--paper) px-4 py-2">
                    <p className="font-semibold text-slate-900">${(item.amount_cents / 100).toFixed(2)}</p>
                    <p className="text-xs text-slate-600">{new Date(item.donated_at).toLocaleString()}</p>
                  </li>
                ))
              )}
            </ul>
          </article>
        </>
      ) : null}
    </section>
  );
}
