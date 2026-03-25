/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { assertSupabaseClient, supabase } from "../lib/supabase";

const AuthContext = createContext(null);
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setAdminLoading(Boolean(data.session?.access_token));
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, updatedSession) => {
      setSession(updatedSession);
      setAdminLoading(Boolean(updatedSession?.access_token));
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const token = session?.access_token;

    if (!token) {
      setIsAdmin(false);
      setAdminLoading(false);
      return;
    }

    let cancelled = false;
    setAdminLoading(true);

    fetch(`${apiBaseUrl}/api/auth/admin/ping`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    })
      .then((response) => {
        if (cancelled) {
          return;
        }

        setIsAdmin(response.ok);
      })
      .catch(() => {
        if (!cancelled) {
          setIsAdmin(false);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAdminLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  const value = useMemo(
    () => ({
      loading,
      session,
      user: session?.user || null,
      hasSupabase: Boolean(supabase),
      isAdmin,
      adminLoading,
    }),
    [adminLoading, isAdmin, loading, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}

export async function signInWithPassword({ email, password }) {
  const client = assertSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });

  if (error) {
    throw error;
  }

  return data;
}

export async function signUpWithPassword({ email, password }) {
  const client = assertSupabaseClient();
  const { error } = await client.auth.signUp({ email, password });

  if (error) {
    throw error;
  }
}

export async function signOut() {
  const client = assertSupabaseClient();
  const { error } = await client.auth.signOut();

  if (error) {
    throw error;
  }
}
