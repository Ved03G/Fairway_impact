import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiGet } from "../lib/api";

export default function CharitiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [charities, setCharities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const initialSearch = useMemo(() => searchParams.get("q") || "", [searchParams]);
  const [query, setQuery] = useState(initialSearch);

  useEffect(() => {
    const q = searchParams.get("q") || "";

    apiGet(`/api/charities${q ? `?search=${encodeURIComponent(q)}` : ""}`)
      .then((payload) => {
        setCharities(payload.items || []);
        setError("");
      })
      .catch((err) => setError(err.message || "Failed to load charities"))
      .finally(() => setLoading(false));
  }, [searchParams]);

  function submitSearch(event) {
    event.preventDefault();
    setLoading(true);

    if (query.trim()) {
      setSearchParams({ q: query.trim() });
    } else {
      setSearchParams({});
    }
  }

  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-black text-(--ink)">Charity Directory</h1>
      <p className="text-slate-600">
        Explore active partner charities and choose who receives your subscription contribution.
      </p>

      <form onSubmit={submitSearch} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, location, or mission"
          className="min-w-70 flex-1 rounded-xl border border-black/10 bg-white/70 px-4 py-2"
        />
        <button type="submit" className="rounded-xl bg-(--ink) px-4 py-2 font-semibold text-white">
          Search
        </button>
      </form>

      {loading ? <p className="text-sm text-slate-500">Loading charities...</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <div className="grid gap-3 md:grid-cols-2">
        {charities.map((charity) => (
          <article key={charity.id} className="rounded-2xl border border-black/10 bg-white/70 p-5">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-(--sage)">
              {charity.is_featured ? "Featured Charity" : "Charity Partner"}
            </p>
            <h2 className="mt-2 text-2xl font-bold text-(--ink)">{charity.name}</h2>
            <p className="mt-2 text-sm text-slate-600">{charity.location || "Location not specified"}</p>
            <p className="mt-3 text-slate-700 line-clamp-3">{charity.description || "No description yet."}</p>

            <Link
              to={`/charities/${charity.id}`}
              className="mt-4 inline-flex rounded-xl bg-(--ocean) px-4 py-2 text-sm font-semibold text-white"
            >
              View profile
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
