import { cookieClient } from "@/lib/supabase/server";
import { StatusSelect } from "@/components/status-select";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const supabase = await cookieClient();
  const { data: apps } = await supabase
    .from("applications")
    .select("id, company, job_title, url, status, applied_at, created_at")
    .order("updated_at", { ascending: false });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Applications</h1>
      {!apps?.length ? (
        <p className="card muted">
          Nothing yet. Install the browser extension, open a job application, and choose “Save application”.
        </p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="muted text-xs uppercase">
              <tr><th className="p-3">Company</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Applied</th></tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id} className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td className="p-3 font-medium">{a.company}</td>
                  <td className="p-3">{a.url ? <a className="underline" href={a.url} target="_blank" rel="noreferrer noopener">{a.job_title}</a> : a.job_title}</td>
                  <td className="p-3"><StatusSelect id={a.id} initial={a.status} /></td>
                  <td className="p-3 muted">{a.applied_at ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
