import { Link } from "react-router-dom";
import { signOut, useAuth } from "../../../context/AuthContext";

const NAV_ITEMS = [
  { key: "overview", label: "Overview", icon: "dashboard" },
  { key: "users", label: "Users", icon: "group" },
  { key: "charities", label: "Charities", icon: "volunteer_activism" },
  { key: "winners", label: "Winners", icon: "emoji_events" },
  { key: "settings", label: "Settings", icon: "settings" },
];

export default function AdminShell({ activeTab, onTabChange, onCreateDraw, children, busy }) {
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="hidden w-64 shrink-0 flex-col bg-surface-container-low p-6 md:flex">
        <div className="mb-8">
          <h1 className="font-headline text-xl font-black text-on-surface">Admin Console</h1>
          <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/70">Management Portal</p>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key || (item.key === "winners" && activeTab === "overview") || (item.key === "settings" && activeTab === "overview");

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onTabChange(item.key === "winners" || item.key === "settings" ? "overview" : item.key)}
                className={`flex w-full items-center gap-3 rounded-r-full px-4 py-3 text-left text-sm font-semibold transition-all ${
                  active
                    ? "bg-surface-container-lowest text-primary shadow-sm"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:translate-x-1"
                }`}
              >
                <span className="material-symbols-outlined text-base">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-5 pt-6">
          <button
            type="button"
            onClick={onCreateDraw}
            disabled={busy}
            className="gradient-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-lg shadow-[rgba(0,62,199,0.2)] disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-sm">add</span>
            Create New Draw
          </button>

          <div className="rounded-xl bg-surface-container-high p-3">
            <p className="text-xs font-bold">{user?.email || "Admin"}</p>
            <p className="text-[10px] text-on-surface-variant">Chief Curator</p>
          </div>

          <Link to="/admin/profile" className="block text-xs font-bold text-on-surface-variant hover:text-primary">
            Profile Settings
          </Link>

          <Link to="/admin/settings" className="block text-xs font-bold text-on-surface-variant hover:text-primary">
            Platform Settings
          </Link>

          <button type="button" onClick={signOut} className="w-full rounded-xl bg-error px-3 py-2 text-xs font-bold uppercase tracking-widest text-white">
            Logout
          </button>

          <Link to="/dashboard" className="block text-xs font-bold text-on-surface-variant hover:text-primary">
            Back to Member Dashboard
          </Link>
        </div>
      </aside>

      <main className="w-full px-6 pb-14 pt-8 md:px-10">{children}</main>
    </div>
  );
}
