import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { fail, handle } from "@/lib/http";

/**
 * Permanently delete the account: uploaded files first, then the auth user.
 * All table rows cascade from auth.users. Requires SUPABASE_SERVICE_ROLE_KEY on the server.
 */
export async function DELETE(req: Request) {
  return handle(req, null, async ({ supabase, userId }) => {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) return fail(501, "Account deletion is not configured on this server");

    const { data: docs } = await supabase.from("documents").select("storage_path");
    const paths = (docs ?? []).map((d) => d.storage_path as string).filter((p) => p.startsWith(`${userId}/`));
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
    if (paths.length) {
      const { error } = await admin.storage.from("documents").remove(paths);
      if (error) throw new Error(error.message);
    }
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  });
}
