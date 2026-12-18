import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { demoClient } from "./demo/client";
import { DEMO_USER_ID, isDemo } from "./demo";
import { cookieClient } from "./supabase/server";

export interface AuthedContext {
  supabase: SupabaseClient;
  userId: string;
}

/**
 * Authenticate an API request. Two ways in:
 *  - browser dashboard: Supabase session cookie
 *  - browser extension: `Authorization: Bearer <supabase access token>`
 * Either way queries run as the user, so row-level security applies.
 */
export async function authenticate(req: Request): Promise<AuthedContext | null> {
  if (isDemo()) return { supabase: demoClient(), userId: DEMO_USER_ID };
  const header = req.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    return error || !data.user ? null : { supabase, userId: data.user.id };
  }
  const supabase = await cookieClient();
  const { data, error } = await supabase.auth.getUser();
  return error || !data.user ? null : { supabase, userId: data.user.id };
}
