import { getSupabaseClient } from "../config/supabase.js";

function getBearerToken(headerValue) {
  if (!headerValue || !headerValue.startsWith("Bearer ")) {
    return null;
  }

  return headerValue.replace("Bearer ", "").trim();
}

export async function requireAuth(req, res, next) {
  const token = getBearerToken(req.headers.authorization);
  const supabase = getSupabaseClient();

  if (!token) {
    return res.status(401).json({ error: "Missing bearer token" });
  }

  if (!supabase) {
    return res.status(500).json({
      error: "Supabase is not configured on server",
    });
  }

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data?.user) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  req.user = data.user;
  req.accessToken = token;
  return next();
}
