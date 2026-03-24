import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { apiGet, apiPost } from "../lib/api";

export default function DashboardPage() {
  const { session, user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [scores, setScores] = useState([]);
  const [score, setScore] = useState("");
  const [playedAt, setPlayedAt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = session?.access_token;

    if (!token) {
      return;
    }

    Promise.all([apiGet("/api/auth/me", token), apiGet("/api/scores", token)])
      .then(([profilePayload, scorePayload]) => {
        setProfile(profilePayload.user);
        setScores(scorePayload.items || []);
      })
      .catch((err) => setError(err.message));
  }, [session]);

  async function submitScore(event) {
    event.preventDefault();

    if (!session?.access_token) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const payload = await apiPost("/api/scores", session.access_token, {
        score: Number(score),
        playedAt,
      });

      setScores(payload.items || []);
      setScore("");
      setPlayedAt("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-black text-(--ink)">Subscriber Dashboard</h1>
      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <p className="text-sm text-slate-500">Logged in as</p>
        <p className="mt-1 text-lg font-semibold text-slate-900">{user?.email}</p>
      </div>
      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <p className="text-sm text-slate-500">Backend Session Check</p>
        {error ? (
          <p className="mt-2 text-sm text-red-600">{error}</p>
        ) : (
          <pre className="mt-2 overflow-auto text-xs text-slate-700">{JSON.stringify(profile, null, 2)}</pre>
        )}
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Add Stableford Score</h2>
        <p className="mt-1 text-sm text-slate-600">The system keeps only your latest 5 scores.</p>

        <form onSubmit={submitScore} className="mt-4 grid gap-3 sm:grid-cols-3">
          <input
            type="number"
            min="1"
            max="45"
            required
            value={score}
            onChange={(e) => setScore(e.target.value)}
            placeholder="Score (1-45)"
            className="rounded-xl border border-black/10 px-3 py-2"
          />
          <input
            type="date"
            required
            value={playedAt}
            onChange={(e) => setPlayedAt(e.target.value)}
            className="rounded-xl border border-black/10 px-3 py-2"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-(--ink) px-3 py-2 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Saving..." : "Save score"}
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white/70 p-6">
        <h2 className="text-xl font-bold text-(--ink)">Latest Scores</h2>
        <ul className="mt-4 grid gap-2">
          {scores.length === 0 ? (
            <li className="text-sm text-slate-600">No scores yet.</li>
          ) : (
            scores.map((item) => (
              <li key={item.id} className="flex items-center justify-between rounded-xl bg-(--paper) px-4 py-2">
                <span className="font-semibold text-slate-900">{item.score} pts</span>
                <span className="text-sm text-slate-600">{new Date(item.playedAt).toLocaleDateString()}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </section>
  );
}
