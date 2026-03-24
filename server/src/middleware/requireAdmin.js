import { env } from "../config/env.js";

export function requireAdmin(req, res, next) {
  const email = req.user?.email?.toLowerCase();

  if (!email || !env.adminEmails.includes(email)) {
    return res.status(403).json({ error: "Admin access required" });
  }

  return next();
}
