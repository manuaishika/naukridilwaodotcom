import { DangerZone } from "@/components/danger-zone";
import { SensitiveForm } from "@/components/sensitive-form";
import { cookieClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const supabase = await cookieClient();
  const { data } = await supabase.from("user_preferences").select("*").maybeSingle();
  return (
    <div className="space-y-6">
      <h1 className="page-title">Settings</h1>
      <section className="space-y-3"><h2 className="serif text-xl font-semibold">Sensitive answers</h2>
        <SensitiveForm initial={{
          work_authorization: data?.work_authorization ?? {}, salary_expectation: data?.salary_expectation ?? null,
          notice_period: data?.notice_period ?? null, willing_to_relocate: data?.willing_to_relocate ?? null, eeo: data?.eeo ?? {},
        }} /></section>
      <section className="space-y-3"><h2 className="serif text-xl font-semibold">Your data</h2><DangerZone /></section>
    </div>
  );
}
