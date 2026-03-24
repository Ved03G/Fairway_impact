import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <section className="rounded-2xl border border-black/10 bg-white/70 p-6">
      <h1 className="text-3xl font-black text-[var(--ink)]">Page not found</h1>
      <p className="mt-2 text-slate-600">The route does not exist yet.</p>
      <Link to="/" className="mt-4 inline-block rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white">
        Back to Home
      </Link>
    </section>
  );
}
