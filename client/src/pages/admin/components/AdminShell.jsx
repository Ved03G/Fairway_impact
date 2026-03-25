import { Link, useNavigate } from "react-router-dom";
import { signOut, useAuth } from "../../../context/AuthContext";

const NAV_ITEMS = [
  { key: "overview", label: "Overview", icon: "dashboard" },
  { key: "user", label: "Users", icon: "group" },
  { key: "draw", label: "Draw Management", icon: "casino" },
  { key: "charity", label: "Charities", icon: "volunteer_activism" },
  { key: "winners", label: "Winners", icon: "emoji_events" },
  { key: "reports", label: "Analytics", icon: "monitoring" },
];

export default function AdminShell({ activeTab, onTabChange, children }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  async function handleAdminLogout() {
    try {
      await signOut();
    } finally {
      navigate("/login", { replace: true, state: { from: "/admin" } });
    }
  }

  return (
    <div className="flex h-screen overflow-hidden bg-surface">
      <aside className="panel-polish sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto p-6 md:flex">
        <div className="mb-8">
          <h1 className="font-headline text-xl font-black text-on-surface">Admin Console</h1>
          <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/70">Management Portal</p>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onTabChange?.(item.key)}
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
          <div className="rounded-xl bg-white/70 p-3 shadow-sm">
            <p className="text-xs font-bold">{user?.email || "Admin"}</p>
            <p className="text-[10px] text-on-surface-variant">Chief Curator</p>
          </div>

          <Link to="/admin/profile" className="inline-flex items-center gap-1 text-xs font-bold text-on-surface-variant underline decoration-transparent underline-offset-4 transition hover:text-primary hover:decoration-primary">
            <span>Profile Settings</span>
            <span aria-hidden="true">&gt;</span>
          </Link>

          <button type="button" onClick={handleAdminLogout} className="w-full rounded-xl bg-[#b91c1c] px-3 py-2 text-xs font-bold uppercase tracking-widest text-white hover:bg-[#991b1b]">
            Logout
          </button>
        </div>
      </aside>

      <main className="h-screen w-full overflow-y-auto px-6 pb-14 pt-8 md:px-10">{children}</main>
    </div>
  );
}
