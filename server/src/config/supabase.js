import { createClient } from "@supabase/supabase-js";
import { env, hasSupabaseConfig } from "./env.js";

let supabaseClient = null;

if (hasSupabaseConfig()) {
  supabaseClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getSupabaseClient() {
  return supabaseClient;
}
