import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import { signOut, useAuth } from "../context/AuthContext";

function navItemClass(active) {
  if (active) {
    return "rounded-full bg-primary/10 px-3 py-1 font-headline text-lg font-bold tracking-tight text-primary";
  }

  return "rounded-full px-3 py-1 font-headline text-lg font-bold tracking-tight text-on-surface-variant transition-colors hover:bg-primary/5 hover:text-primary";
}

export default function UserTopNav({ active = "" }) {
  const { isAdmin, user } = useAuth();
  const profilePath = isAdmin ? "/admin/profile" : "/profile";
  const dashboardPath = isAdmin ? "/admin" : "/dashboard";
  const isSignedIn = Boolean(user);

  return (
    <nav className="fixed top-0 z-50 w-full bg-[rgba(249,249,252,0.78)] shadow-xl shadow-black/5 backdrop-blur-md">
      <div className="mx-auto flex h-20 w-full max-w-400 items-center justify-between px-6 md:px-8">
        <Link to="/" className="transition-transform hover:scale-[1.01]">
          <BrandLogo compact />
        </Link>

        <div className="hidden items-center gap-4 md:flex">
          {isSignedIn ? (
            <>
              <Link to={dashboardPath} className={navItemClass(active === "dashboard")}>
                Dashboard
              </Link>
              <Link to="/draws" className={navItemClass(active === "draws")}>
                Draws
              </Link>
            </>
          ) : null}
          <Link to="/charities" className={navItemClass(active === "charity")}>
            Charity
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {isSignedIn ? (
            <>
              <Link to={profilePath} className="font-headline text-lg font-bold tracking-tight text-primary">
                Profile
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="rounded-full bg-[#0f766e] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#115e59]"
              >
                Logout
              </button>
            </>
          ) : (
            <Link to="/login" className="font-headline text-lg font-bold tracking-tight text-primary">
              Login
            </Link>
          )}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-400 gap-2 px-4 pb-3 md:hidden">
        {isSignedIn ? (
          <>
            <Link to={dashboardPath} className={`flex-1 rounded-full px-3 py-2 text-center text-sm font-bold ${active === "dashboard" ? "bg-primary/10 text-primary" : "bg-surface-container-low text-on-surface-variant"}`}>
              Dashboard
            </Link>
            <Link to="/draws" className={`flex-1 rounded-full px-3 py-2 text-center text-sm font-bold ${active === "draws" ? "bg-primary/10 text-primary" : "bg-surface-container-low text-on-surface-variant"}`}>
              Draws
            </Link>
          </>
        ) : null}
        <Link to="/charities" className={`flex-1 rounded-full px-3 py-2 text-center text-sm font-bold ${active === "charity" ? "bg-primary/10 text-primary" : "bg-surface-container-low text-on-surface-variant"}`}>
          Charity
        </Link>
      </div>
    </nav>
  );
}
