import { Router } from "express";
import { hasSupabaseConfig } from "../config/env.js";
import { getSupabaseAdminClient, getSupabaseClient } from "../config/supabase.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { ensureProfileForUser } from "../services/userProfileSync.js";

const authRouter = Router();

function getDbClient() {
  return getSupabaseAdminClient() || getSupabaseClient();
}

function sanitizeText(value) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

authRouter.get("/session", (req, res) => {
  const hasToken = Boolean(req.headers.authorization);

  res.status(200).json({
    authenticated: hasToken,
    user: null,
    supabaseReady: hasSupabaseConfig(),
    message: hasToken
      ? "Use /me endpoint with a valid token to fetch user details"
      : "Sign in from frontend and attach a bearer token",
  });
});

authRouter.get("/me", requireAuth, (req, res) => {
  return (async () => {
    const db = getDbClient();

    if (!db) {
      return res.status(500).json({ error: "Supabase is not configured" });
    }

    const ensured = await ensureProfileForUser(req.user);
    if (!ensured.ok) {
      return res.status(500).json({ error: `Unable to ensure profile: ${ensured.reason}` });
    }

    const { data: profile, error } = await db
      .from("profiles")
      .select("id,role,full_name,avatar_url,country_code,created_at,updated_at")
      .eq("id", req.user.id)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.status(200).json({
      authenticated: true,
      user: {
        id: req.user.id,
        email: req.user.email,
        metadata: req.user.user_metadata || {},
      },
      profile: profile || null,
    });
  })();
});

authRouter.patch("/me", requireAuth, async (req, res) => {
  const db = getDbClient();
  const admin = getSupabaseAdminClient();

  if (!db) {
    return res.status(500).json({ error: "Supabase is not configured" });
  }

  const ensured = await ensureProfileForUser(req.user);
  if (!ensured.ok) {
    return res.status(500).json({ error: `Unable to ensure profile: ${ensured.reason}` });
  }

  const updates = {};
  if (Object.prototype.hasOwnProperty.call(req.body || {}, "fullName")) {
    updates.full_name = sanitizeText(req.body.fullName);
  }
  if (Object.prototype.hasOwnProperty.call(req.body || {}, "avatarUrl")) {
    updates.avatar_url = sanitizeText(req.body.avatarUrl);
  }
  if (Object.prototype.hasOwnProperty.call(req.body || {}, "countryCode")) {
    const cc = sanitizeText(req.body.countryCode);
    updates.country_code = cc ? cc.toUpperCase().slice(0, 2) : null;
  }

  if (Object.keys(updates).length > 0) {
    updates.updated_at = new Date().toISOString();

    const { error: updateError } = await db.from("profiles").update(updates).eq("id", req.user.id);
    if (updateError) {
      return res.status(500).json({ error: updateError.message });
    }
  }

  if (req.body?.notificationSettings && typeof req.body.notificationSettings === "object") {
    if (!admin) {
      return res.status(500).json({ error: "Supabase admin client is not configured" });
    }

    const currentMetadata = req.user.user_metadata || {};
    const mergedNotifications = {
      emailNotifications: Boolean(req.body.notificationSettings.emailNotifications),
      drawReminders: Boolean(req.body.notificationSettings.drawReminders),
      marketingUpdates: Boolean(req.body.notificationSettings.marketingUpdates),
    };

    const { error: metadataError } = await admin.auth.admin.updateUserById(req.user.id, {
      user_metadata: {
        ...currentMetadata,
        notificationSettings: mergedNotifications,
      },
    });

    if (metadataError) {
      return res.status(500).json({ error: metadataError.message });
    }
  }

  const [{ data: profile, error: profileError }, { data: authUser, error: authUserError }] = await Promise.all([
    db
      .from("profiles")
      .select("id,role,full_name,avatar_url,country_code,created_at,updated_at")
      .eq("id", req.user.id)
      .maybeSingle(),
    getSupabaseClient()?.auth.getUser(req.accessToken),
  ]);

  if (profileError) {
    return res.status(500).json({ error: profileError.message });
  }

  if (authUserError) {
    return res.status(500).json({ error: authUserError.message });
  }

  return res.status(200).json({
    message: "Profile and settings updated",
    profile: profile || null,
    user: {
      id: authUser?.user?.id || req.user.id,
      email: authUser?.user?.email || req.user.email,
      metadata: authUser?.user?.user_metadata || req.user.user_metadata || {},
    },
  });
});

authRouter.get("/admin/ping", requireAuth, requireAdmin, (_req, res) => {
  res.status(200).json({ ok: true, scope: "admin" });
});

export default authRouter;
