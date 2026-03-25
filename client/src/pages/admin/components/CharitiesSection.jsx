import { useMemo, useState } from "react";
import { formatInr } from "../../../lib/currency";

function money(value) {
  return formatInr(value);
}

export default function CharitiesSection({
  charities,
  busy,
  openModal,
  setOpenModal,
  draft,
  setDraft,
  metrics,
  setMetrics,
  onCreateCharity,
  onToggleCharity,
  onDeleteCharity,
  contributionStats,
}) {
  const totals = contributionStats?.totals || {
    allTimeCents: 0,
    monthCents: 0,
    quarterCents: 0,
    donationCount: 0,
  };
  const topContributors = useMemo(() => (contributionStats?.items || []).slice(0, 5), [contributionStats]);
  const [editingCharity, setEditingCharity] = useState(null);
  const [editDraft, setEditDraft] = useState({
    name: "",
    description: "",
    imageUrl: "",
    websiteUrl: "",
    location: "",
    isFeatured: false,
    isActive: true,
  });

  function updateDraft(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function addMetric() {
    setMetrics((current) => [...current, { name: "", unit: "" }]);
  }

  function updateMetric(index, key, value) {
    setMetrics((current) => {
      const next = [...current];
      next[index] = { ...next[index], [key]: value };
      return next;
    });
  }

  function removeMetric(index) {
    setMetrics((current) => current.filter((_, idx) => idx !== index));
  }

  function startEdit(charity) {
    setEditingCharity(charity);
    setEditDraft({
      name: charity.name || "",
      description: charity.description || "",
      imageUrl: charity.image_url || "",
      websiteUrl: charity.website_url || "",
      location: charity.location || "",
      isFeatured: Boolean(charity.is_featured),
      isActive: Boolean(charity.is_active),
    });
  }

  async function submitEdit(event) {
    event.preventDefault();

    if (!editingCharity) {
      return;
    }

    await onToggleCharity(editingCharity.id, editDraft);
    setEditingCharity(null);
  }

  return (
    <>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-5xl font-extrabold tracking-tight">Charity Management</h1>
          <p className="mt-2 text-on-surface-variant">Curate and oversee platform impact partners.</p>
        </div>
        <button type="button" onClick={() => setOpenModal(true)} className="gradient-primary rounded-xl px-6 py-3 text-sm font-bold text-white shadow-lg">
          Add New Charity
        </button>
      </header>

      <section className="mb-12 grid grid-cols-1 gap-6 md:grid-cols-3">
        <article className="rounded-4xl border border-outline-variant/10 bg-surface-container-low p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-tertiary">Total Contributions</p>
          <h3 className="mt-4 font-headline text-5xl font-black">{money((Number(totals.allTimeCents || 0) / 100).toFixed(0))}</h3>
          <p className="mt-3 text-primary font-bold">This month {money((Number(totals.monthCents || 0) / 100).toFixed(0))}</p>
        </article>

        <article className="rounded-4xl border border-outline-variant/10 bg-surface-container-lowest p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Active Partners</p>
          <h3 className="mt-4 font-headline text-5xl font-black">{charities.filter((item) => item.is_active).length}</h3>
          <p className="mt-3 text-on-surface-variant">Global philanthropic entities</p>
        </article>

        <article className="rounded-4xl border border-outline-variant/10 bg-surface-container-lowest p-8 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Donation Activity</p>
          <h3 className="mt-4 font-headline text-5xl font-black">{Number(totals.donationCount || 0).toLocaleString()}</h3>
          <p className="mt-3 text-on-surface-variant">Last 3 months {money((Number(totals.quarterCents || 0) / 100).toFixed(0))}</p>
        </article>
      </section>

      <section className="mb-12 overflow-hidden rounded-3xl border border-outline-variant/10 bg-surface-container-lowest">
        <div className="border-b border-outline-variant/10 px-6 py-4">
          <h3 className="font-headline text-2xl font-bold">Contribution Monitor</h3>
        </div>
        {(topContributors || []).length === 0 ? (
          <p className="px-6 py-6 text-sm text-on-surface-variant">No contribution data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-surface-container-low">
                <tr>
                  <th className="px-4 py-3 text-left text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">Charity</th>
                  <th className="px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">All Time</th>
                  <th className="px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">This Month</th>
                  <th className="px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">Last 3 Months</th>
                </tr>
              </thead>
              <tbody>
                {topContributors.map((item) => (
                  <tr key={item.charityId} className="border-t border-outline-variant/10">
                    <td className="px-4 py-3 font-semibold text-on-surface">{item.charityName}</td>
                    <td className="px-4 py-3 text-right font-bold">{money((Number(item.allTimeCents || 0) / 100).toFixed(0))}</td>
                    <td className="px-4 py-3 text-right">{money((Number(item.monthCents || 0) / 100).toFixed(0))}</td>
                    <td className="px-4 py-3 text-right">{money((Number(item.quarterCents || 0) / 100).toFixed(0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <div className="mb-6 flex items-center justify-between">
          <h3 className="font-headline text-3xl font-bold">Current Partners</h3>
          <button type="button" onClick={() => setOpenModal(true)} className="text-sm font-bold text-primary">+ Add New</button>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {charities.map((charity) => (
            <article key={charity.id} className="overflow-hidden rounded-4xl border border-outline-variant/10 bg-surface-container-lowest transition-transform hover:-translate-y-1">
              <div className="relative h-52 overflow-hidden">
                {charity.image_url ? (
                  <img className="h-full w-full object-cover" src={charity.image_url} alt={charity.name} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-surface-container-high text-sm text-on-surface-variant">No image</div>
                )}
                <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 text-white">
                  <h4 className="font-headline text-2xl font-bold">{charity.name}</h4>
                  <p className="text-xs text-white/80">{charity.location || "No location"}</p>
                </div>
              </div>

              <div className="p-6">
                <div className="mb-6 grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Featured</p>
                    <p className="text-xl font-black text-primary">{charity.is_featured ? "Yes" : "No"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Status</p>
                    <p className="text-xl font-black text-on-surface">{charity.is_active ? "Active" : "Paused"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Slug</p>
                    <p className="text-sm font-black text-on-surface">{charity.slug}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-outline-variant/10 pt-4">
                  <button type="button" onClick={() => startEdit(charity)} disabled={busy} className="rounded-xl bg-surface-container-low px-4 py-2 text-xs font-bold uppercase disabled:opacity-50">
                    Edit
                  </button>
                  <button type="button" onClick={() => onToggleCharity(charity.id, { isFeatured: !charity.is_featured })} disabled={busy} className="rounded-xl bg-surface-container-low px-4 py-2 text-xs font-bold uppercase">
                    {charity.is_featured ? "Unfeature" : "Feature"}
                  </button>
                  <button type="button" onClick={() => onToggleCharity(charity.id, { isActive: !charity.is_active })} disabled={busy} className="rounded-xl bg-primary px-4 py-2 text-xs font-bold uppercase text-white">
                    {charity.is_active ? "Deactivate" : "Activate"}
                  </button>
                  <button type="button" onClick={() => onDeleteCharity(charity.id)} disabled={busy} className="rounded-xl bg-error px-4 py-2 text-xs font-bold uppercase text-white disabled:opacity-50">
                    Deactivate
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {openModal ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
          <div className="h-full w-full max-w-xl overflow-y-auto rounded-l-[2.5rem] bg-white p-8">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="font-headline text-4xl font-extrabold tracking-tight">Add New Partner</h3>
              <button type="button" onClick={() => setOpenModal(false)} className="rounded-full bg-surface-container-low p-3">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={onCreateCharity} className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Hero Image URL</label>
                  <input value={draft.imageUrl} onChange={(event) => updateDraft("imageUrl", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="https://..." />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Website URL</label>
                  <input value={draft.websiteUrl} onChange={(event) => updateDraft("websiteUrl", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="https://..." />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">Charity Name</label>
                <input required value={draft.name} onChange={(event) => updateDraft("name", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="e.g. Clean Water Foundation" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">Slug</label>
                <input value={draft.slug} onChange={(event) => updateDraft("slug", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="auto if blank" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">Description</label>
                <textarea required value={draft.description} onChange={(event) => updateDraft("description", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" rows={4} placeholder="Tell the editorial story of this charity..." />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold">Location</label>
                  <input value={draft.location} onChange={(event) => updateDraft("location", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="London, UK" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-bold">Platform Allocation (%)</label>
                  <input value={draft.allocationPercent} onChange={(event) => updateDraft("allocationPercent", event.target.value)} type="number" min="0" max="100" className="w-full rounded-xl bg-surface-container-low px-4 py-3" placeholder="0" />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold">Primary Focus</label>
                  <select value={draft.primaryFocus} onChange={(event) => updateDraft("primaryFocus", event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3">
                    <option value="Education">Education</option>
                    <option value="Environment">Environment</option>
                    <option value="Health">Health</option>
                    <option value="Community">Community</option>
                  </select>
                </div>
                <div className="flex items-end gap-6 pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={draft.isFeatured} onChange={(event) => updateDraft("isFeatured", event.target.checked)} />
                    Featured
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={draft.isActive} onChange={(event) => updateDraft("isActive", event.target.checked)} />
                    Active
                  </label>
                </div>
              </div>

              <div className="space-y-4 rounded-xl bg-surface-container-low p-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-headline text-lg font-bold">Impact Metrics</h4>
                  <button type="button" onClick={addMetric} className="text-sm font-bold text-primary">+ Add Metric</button>
                </div>
                {metrics.map((metric, index) => (
                  <div key={`metric-${index}`} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                    <input value={metric.name} onChange={(event) => updateMetric(index, "name", event.target.value)} className="rounded-lg bg-surface-container-lowest px-3 py-2" placeholder="Metric name" />
                    <input value={metric.unit} onChange={(event) => updateMetric(index, "unit", event.target.value)} className="rounded-lg bg-surface-container-lowest px-3 py-2" placeholder="Unit" />
                    <button type="button" onClick={() => removeMetric(index)} className="rounded-lg bg-error/10 px-3 py-2 text-error">
                      <span className="material-symbols-outlined text-sm">delete</span>
                    </button>
                  </div>
                ))}
              </div>

              <div className="sticky bottom-0 flex gap-3 bg-white pt-4">
                <button type="button" onClick={() => setOpenModal(false)} className="flex-1 rounded-xl border border-outline-variant/40 py-3 font-bold">Discard</button>
                <button type="submit" disabled={busy} className="gradient-primary flex-2 rounded-xl py-3 font-bold text-white disabled:opacity-50">Publish Partner</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {editingCharity ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
          <div className="h-full w-full max-w-xl overflow-y-auto rounded-l-[2.5rem] bg-white p-8">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="font-headline text-3xl font-extrabold tracking-tight">Edit Charity</h3>
              <button type="button" onClick={() => setEditingCharity(null)} className="rounded-full bg-surface-container-low p-3">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={submitEdit} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-bold">Name</label>
                <input required value={editDraft.name} onChange={(event) => setEditDraft((current) => ({ ...current, name: event.target.value }))} className="w-full rounded-xl bg-surface-container-low px-4 py-3" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">Description</label>
                <textarea value={editDraft.description} onChange={(event) => setEditDraft((current) => ({ ...current, description: event.target.value }))} className="w-full rounded-xl bg-surface-container-low px-4 py-3" rows={4} />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold">Image URL</label>
                  <input value={editDraft.imageUrl} onChange={(event) => setEditDraft((current) => ({ ...current, imageUrl: event.target.value }))} className="w-full rounded-xl bg-surface-container-low px-4 py-3" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-bold">Website URL</label>
                  <input value={editDraft.websiteUrl} onChange={(event) => setEditDraft((current) => ({ ...current, websiteUrl: event.target.value }))} className="w-full rounded-xl bg-surface-container-low px-4 py-3" />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">Location</label>
                <input value={editDraft.location} onChange={(event) => setEditDraft((current) => ({ ...current, location: event.target.value }))} className="w-full rounded-xl bg-surface-container-low px-4 py-3" />
              </div>

              <div className="flex gap-5">
                <label className="inline-flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={editDraft.isFeatured} onChange={(event) => setEditDraft((current) => ({ ...current, isFeatured: event.target.checked }))} />
                  Featured
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={editDraft.isActive} onChange={(event) => setEditDraft((current) => ({ ...current, isActive: event.target.checked }))} />
                  Active
                </label>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEditingCharity(null)} className="flex-1 rounded-xl border border-outline-variant/40 py-3 font-bold">Cancel</button>
                <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-primary py-3 font-bold text-white disabled:opacity-50">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
