import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, allowAdmin = true }) {
  const { loading, user, isAdmin, adminLoading } = useAuth();
  const location = useLocation();

  if (loading || adminLoading) {
    return <p className="text-sm text-slate-500">Checking session...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!allowAdmin && isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
