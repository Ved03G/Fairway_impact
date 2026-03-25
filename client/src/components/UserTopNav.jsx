import { Link } from "react-router-dom";
import { signOut, useAuth } from "../context/AuthContext";

function navItemClass(active) {
  if (active) {
    return "border-b-2 border-primary font-headline text-lg font-bold tracking-tight text-primary";
  }

  return "font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors hover:text-primary";
}

export default function UserTopNav({ active = "" }) {
  const { isAdmin } = useAuth();
  const profilePath = isAdmin ? "/admin/profile" : "/profile";

  return (
    <nav className="fixed top-0 z-50 w-full bg-[rgba(249,249,252,0.7)] shadow-xl shadow-black/5 backdrop-blur-md">
      <div className="mx-auto flex h-20 w-full max-w-400 items-center justify-between px-6 md:px-8">
        <Link to="/" className="font-headline text-2xl font-black tracking-tight text-on-surface">
          Editorial Impact
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          <Link to="/dashboard" className={navItemClass(active === "dashboard")}>
            Dashboard
          </Link>
          <Link to="/draws" className={navItemClass(active === "draws")}>
            Draws
          </Link>
          <Link to="/charities" className={navItemClass(active === "charity")}>
            Charity
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <Link to={profilePath} className="font-headline text-lg font-bold tracking-tight text-primary">
            Profile
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700"
          >
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}
