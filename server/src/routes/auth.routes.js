import { Router } from "express";
import { hasSupabaseConfig } from "../config/env.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";

const authRouter = Router();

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
  res.status(200).json({
    authenticated: true,
    user: {
      id: req.user.id,
      email: req.user.email,
      metadata: req.user.user_metadata || {},
    },
  });
});

authRouter.get("/admin/ping", requireAuth, requireAdmin, (_req, res) => {
  res.status(200).json({ ok: true, scope: "admin" });
});

export default authRouter;
