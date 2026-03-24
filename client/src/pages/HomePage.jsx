export default function HomePage() {
  return (
    <section className="grid gap-8 rounded-3xl border border-black/5 bg-white/70 p-8 shadow-xl backdrop-blur md:grid-cols-2 md:p-12">
      <div>
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[var(--sage)]">
          Charity First Golf Platform
        </p>
        <h1 className="mb-4 text-4xl font-black leading-tight text-[var(--ink)] md:text-6xl">
          Track scores. Fund causes. Win monthly draws.
        </h1>
        <p className="max-w-xl text-lg text-slate-700">
          Subscription-powered play with transparent charity impact and draw rewards.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl bg-[var(--paper)] p-5">
          <p className="text-sm text-slate-500">Plans</p>
          <p className="mt-2 text-3xl font-bold text-[var(--ink)]">Monthly + Yearly</p>
        </article>
        <article className="rounded-2xl bg-[var(--paper)] p-5">
          <p className="text-sm text-slate-500">Scores</p>
          <p className="mt-2 text-3xl font-bold text-[var(--ink)]">Latest 5</p>
        </article>
        <article className="rounded-2xl bg-[var(--paper)] p-5">
          <p className="text-sm text-slate-500">Charity Minimum</p>
          <p className="mt-2 text-3xl font-bold text-[var(--ink)]">10%</p>
        </article>
        <article className="rounded-2xl bg-[var(--paper)] p-5">
          <p className="text-sm text-slate-500">Draw Tiers</p>
          <p className="mt-2 text-3xl font-bold text-[var(--ink)]">5 / 4 / 3</p>
        </article>
      </div>
    </section>
  );
}
