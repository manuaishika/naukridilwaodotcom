import Link from "next/link";
import { StatusSelect } from "@/components/status-select";
import { cookieClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Applications" };

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—");

export default async function Dashboard() {
  const supabase = await cookieClient();
  const { data } = await supabase
    .from("applications")
    .select("id, company, job_title, url, status, applied_at, created_at, updated_at")
    .order("updated_at", { ascending: false });
  const apps = data ?? [];
  const n = (s: string) => apps.filter((a) => a.status === s).length;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="page-title">Applications</h1>
        <p className="lede">Everything you’ve saved from the extension. Change a status as things move along.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[["Total", apps.length], ["Drafts", n("draft")], ["Applied", n("applied")], ["Interviewing", n("interview")], ["Offers", n("offer")]].map(([label, v]) => (
          <div key={label} className="stat"><b>{v}</b><span>{label}</span></div>
        ))}
      </div>

      {apps.length === 0 ? (
        <div className="card space-y-2 text-center" style={{ padding: 32 }}>
          <h2 className="serif text-xl font-semibold">No applications yet</h2>
          <p className="muted text-sm">Install the browser extension, open a job application, and choose “Save application”.</p>
          <div><Link href="/extension" className="btn btn-primary">Set up the extension</Link></div>
        </div>
      ) : (
        <div className="card table-wrap p-0">
          <table className="data-table">
            <thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Applied</th></tr></thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td data-label="Company" className="font-medium">{a.company}</td>
                  <td data-label="Role">
                    {a.url ? <a className="underline decoration-[var(--line)] underline-offset-4 hover:decoration-[var(--accent)]" href={a.url} target="_blank" rel="noreferrer noopener">{a.job_title}</a> : a.job_title}
                  </td>
                  <td data-label="Status"><StatusSelect key={`${a.id}:${a.status}`} id={a.id} initial={a.status} /></td>
                  <td data-label="Applied" className="muted">{fmt(a.applied_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
