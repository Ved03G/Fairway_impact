function money(cents) {
  return `$${(Number(cents || 0) / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export default function OverviewSection({
  stats,
  onTabChange,
}) {
  const panels = [
    {
      key: "user",
      title: "User Management",
      subtitle: "View/edit profiles, subscriptions, and golf scores.",
    },
    {
      key: "draw",
      title: "Draw Management",
      subtitle: "Configure draw mode, run simulations, publish results.",
    },
    {
      key: "charity",
      title: "Charity Management",
      subtitle: "Add/edit/delete charities and manage content/media.",
    },
    {
      key: "winners",
      title: "Winners Management",
      subtitle: "View winners, verify submissions, and mark payouts.",
    },
    {
      key: "reports",
      title: "Reports & Analytics",
      subtitle: "Users, pool totals, charity contributions, draw stats.",
    },
  ];

  return (
    <>
      <header className="mb-10">
        <div>
          <h2 className="font-headline text-4xl font-black tracking-tight">Admin Overview</h2>
          <p className="mt-2 text-sm text-on-surface-variant">Use the dedicated tabs for operations. This page surfaces platform health at a glance.</p>
        </div>
      </header>

      <section className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-4">
        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Total Users</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{stats.totalUsers.toLocaleString()}</h3>
            <span className="text-xs font-bold text-primary">{stats.userGrowthLabel}</span>
          </div>
        </article>

        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Prize Pool Total</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{money(stats.totalPoolCents)}</h3>
            <span className="text-xs font-bold text-primary">{stats.poolGrowthLabel}</span>
          </div>
        </article>

        <article className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Charity Impact</p>
          <div className="mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{money(stats.charityImpactCents)}</h3>
            <span className="text-xs font-bold text-tertiary">Philanthropic Hub</span>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 shadow-sm">
          <div className="pointer-events-none absolute inset-0 opacity-10 gradient-primary" />
          <p className="relative text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Draw Integrity</p>
          <div className="relative mt-4 flex items-end justify-between">
            <h3 className="font-headline text-4xl font-black">{stats.drawEfficiency}%</h3>
            <span className="text-xs font-bold text-primary">Validated</span>
          </div>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {panels.map((panel) => (
          <article key={panel.key} className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <h3 className="font-headline text-2xl font-bold">{panel.title}</h3>
            <p className="mt-2 text-sm text-on-surface-variant">{panel.subtitle}</p>
            <button
              type="button"
              onClick={() => onTabChange?.(panel.key)}
              className="mt-5 rounded-xl bg-surface-container-high px-4 py-2 text-sm font-bold"
            >
              Open {panel.title}
            </button>
          </article>
        ))}
      </section>
    </>
  );
}
