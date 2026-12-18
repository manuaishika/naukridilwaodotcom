import { AcceptAll } from "@/components/accept-all";
import { ContactForm } from "@/components/contact-form";
import { RecordCard, type Field } from "@/components/record-card";
import { loadRows } from "@/lib/load-profile";
import { cookieClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

const F: Record<string, Field[]> = {
  experiences: [
    { name: "company", label: "Company" }, { name: "title", label: "Title" }, { name: "location", label: "Location" },
    { name: "start_date", label: "Start (YYYY-MM)" }, { name: "end_date", label: "End (blank if current)" },
    { name: "bullets", label: "What you did (one per line)", kind: "lines" },
  ],
  education: [
    { name: "institution", label: "Institution" }, { name: "degree", label: "Degree" }, { name: "field_of_study", label: "Field" },
    { name: "start_date", label: "Start" }, { name: "end_date", label: "End" }, { name: "grade", label: "Grade" },
  ],
  skills: [{ name: "name", label: "Skill" }, { name: "years_experience", label: "Years", kind: "number" }],
  projects: [
    { name: "name", label: "Name" }, { name: "description", label: "Description", kind: "textarea" },
    { name: "bullets", label: "Highlights (one per line)", kind: "lines" }, { name: "technologies", label: "Technologies (one per line)", kind: "lines" },
  ],
  achievements: [{ name: "title", label: "Title" }, { name: "description", label: "Details", kind: "textarea" }],
  saved_answers: [{ name: "question", label: "Question" }, { name: "answer", label: "Your answer", kind: "textarea" }],
};

const titleOf: Record<string, (r: Record<string, any>) => string> = {
  experiences: (r) => `${r.title} — ${r.company}`,
  education: (r) => `${r.degree ?? "Studies"} — ${r.institution}`,
  skills: (r) => r.name,
  projects: (r) => r.name,
  achievements: (r) => r.title,
  saved_answers: (r) => r.question,
};

const SECTIONS: Array<[string, string]> = [
  ["experiences", "Work experience"], ["education", "Education"], ["skills", "Skills"],
  ["projects", "Projects"], ["achievements", "Achievements & activities"], ["saved_answers", "Saved answers"],
];

export default async function Profile() {
  const supabase = await cookieClient();
  const { data: auth } = await supabase.auth.getUser();
  const rows = await loadRows(supabase, auth.user!.id);
  const p = rows.profile ?? {};
  const links = (p.links ?? {}) as Record<string, string>;

  const pending = SECTIONS.filter(([t]) => t !== "saved_answers").map(([t]) => ({
    t, n: ((rows as any)[t] as any[]).filter((r) => r.provenance === "ai_suggested").length,
  }));
  const pendingCount = pending.reduce((s, x) => s + x.n, 0);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="page-title">Your career profile</h1>
        <p className="lede">Every answer is built only from these records, and each one shows where it came from.</p>
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <span className="flex items-center gap-2"><span className="badge badge-verified">verified</span><span className="muted">confirmed and backed by a document. Used.</span></span>
          <span className="flex items-center gap-2"><span className="badge badge-user_provided">user provided</span><span className="muted">you entered or confirmed it. Used.</span></span>
          <span className="flex items-center gap-2"><span className="badge badge-ai_suggested">ai suggested</span><span className="muted">imported, awaiting your review. Ignored.</span></span>
        </div>
        <nav aria-label="Sections" className="flex flex-wrap gap-1">
          <a className="nav-link" href="#contact">Contact</a>
          {SECTIONS.map(([t, h]) => <a key={t} className="nav-link" href={`#${t}`}>{h} <span className="muted">{((rows as any)[t] as any[]).length}</span></a>)}
        </nav>
      </div>

      {pendingCount > 0 && <AcceptAll tables={pending.filter((x) => x.n).map((x) => x.t)} count={pendingCount} />}

      <section id="contact" className="scroll-mt-20 space-y-3">
        <h2 className="serif text-xl font-semibold">Contact</h2>
        <ContactForm initial={{
          full_name: p.full_name ?? "", email: p.email ?? "", phone: p.phone ?? "", location: p.location ?? "",
          headline: p.headline ?? "", summary: p.summary ?? "",
          linkedin: links.linkedin ?? "", github: links.github ?? "", portfolio: links.portfolio ?? "",
        }} />
      </section>

      {SECTIONS.map(([table, heading]) => {
        const list = (rows as any)[table] as Array<Record<string, any>>;
        return (
          <section key={table} id={table} className="scroll-mt-20 space-y-3">
            <h2 className="serif text-xl font-semibold">{heading}</h2>
            {list.map((r) => (
              <RecordCard key={r.id} table={table} id={r.id} provenance={r.provenance} title={titleOf[table]!(r)} fields={F[table]!} values={r} />
            ))}
            <details className="card">
              <summary className="cursor-pointer text-sm">+ Add</summary>
              <div className="pt-3"><RecordCard table={table} id={null} title="New" fields={F[table]!} values={{}} /></div>
            </details>
          </section>
        );
      })}
    </div>
  );
}
