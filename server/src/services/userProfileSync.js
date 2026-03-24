import { getSupabaseAdminClient } from "../config/supabase.js";

function fallbackName(email) {
  if (!email) {
    return "Subscriber";
  }

  return email.split("@")[0] || "Subscriber";
}

export async function ensureProfileForUser(user) {
  const admin = getSupabaseAdminClient();

  if (!admin || !user?.id) {
    return { ok: false, reason: "missing-admin-client-or-user-id" };
  }

  const payload = {
    id: user.id,
    full_name: user.user_metadata?.full_name || fallbackName(user.email),
    updated_at: new Date().toISOString(),
  };

  const { error } = await admin.from("profiles").upsert(payload, { onConflict: "id" });

  if (error) {
    return { ok: false, reason: error.message };
  }

  return { ok: true };
}
