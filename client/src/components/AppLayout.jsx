import { Link, NavLink, Outlet } from "react-router-dom";
import { useLocation } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import { signOut, useAuth } from "../context/AuthContext";

function navClassName({ isActive }) {
  return [
    "rounded-full px-3 py-1 text-sm font-semibold transition",
    isActive ? "bg-[var(--ink)] text-white" : "text-slate-700 hover:bg-black/5",
  ].join(" ");
}

export default function AppLayout() {
  const { user, isAdmin } = useAuth();
  const location = useLocation();

  if (
    location.pathname === "/"
    || location.pathname === "/login"
    || location.pathname === "/dashboard"
    || location.pathname === "/draws"
    || location.pathname === "/charities"
    || location.pathname === "/profile"
    || location.pathname.startsWith("/admin")
    || location.pathname.startsWith("/charities/")
  ) {
    return <Outlet />;
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-8 md:px-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="transition-transform hover:scale-[1.01]">
          <BrandLogo compact />
        </Link>

        <nav className="flex items-center gap-2 rounded-full border border-black/10 bg-white/70 p-1 backdrop-blur">
          <NavLink to="/" className={navClassName} end>
            Home
          </NavLink>
          <NavLink to="/dashboard" className={navClassName}>
            Dashboard
          </NavLink>
          <NavLink to="/charities" className={navClassName}>
            Charities
          </NavLink>
          {isAdmin ? (
            <NavLink to="/admin" className={navClassName}>
              Admin
            </NavLink>
          ) : null}
          {!user ? (
            <NavLink to="/login" className={navClassName}>
              Login
            </NavLink>
          ) : (
            <button
              type="button"
              onClick={signOut}
              className="rounded-full px-3 py-1 text-sm font-semibold text-slate-700 transition hover:bg-black/5"
            >
              Logout
            </button>
          )}
        </nav>
      </header>

      <Outlet />
    </main>
  );
}
