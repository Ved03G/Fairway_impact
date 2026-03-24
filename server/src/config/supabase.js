import { createClient } from "@supabase/supabase-js";
import { env, hasSupabaseAdminConfig, hasSupabaseConfig } from "./env.js";

let supabaseClient = null;
let supabaseAdminClient = null;

if (hasSupabaseConfig()) {
  supabaseClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

if (hasSupabaseAdminConfig()) {
  supabaseAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getSupabaseClient() {
  return supabaseClient;
}

export function getSupabaseAdminClient() {
  return supabaseAdminClient;
}
