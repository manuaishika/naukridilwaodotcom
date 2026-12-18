import Link from "next/link";
import { AnswerPreview } from "@/components/answer-preview";
import { isDemo } from "@/lib/demo";

const STEPS = [
  ["Import your history", "Upload your CV and add certificates. We turn them into records you review and confirm. Nothing unconfirmed is ever used."],
  ["Open a job application", "The extension reads the posting and the form, and works out what each question is really asking."],
  ["Review evidence-backed answers", "Every answer shows its sources and a confidence level. Where your profile has no evidence, we ask you."],
  ["Fill, then submit yourself", "Approved answers go into the form. You check the page and press submit. We never do."],
] as const;

const PROMISES = [
  ["Cites its sources", "Each answer lists the parts of your profile it came from. Numbers, dates and employers in the text are checked against them."],
  ["Three kinds of fact", "Verified, provided by you, or AI-suggested. AI suggestions are ignored until you confirm them."],
  ["Asks instead of guessing", "No evidence for “tell us about a conflict”? You get a question, not an invented story."],
  ["Sensitive answers stay yours", "Work authorisation, salary and diversity questions are filled only from answers you saved. Consent boxes are never ticked."],
  ["Never submits", "There is no code path that presses submit or next. The last click is always yours."],
  ["Minimal access", "No blanket website permissions. The assistant opens only on the page you choose, when you click."],
] as const;

export default function Landing() {
  const demo = isDemo();
  return (
    <>
      <section className="container grid items-center gap-10 pb-6 pt-10 md:grid-cols-2 md:pt-16">
        <div className="space-y-6">
          <span className="badge badge-ai_suggested">Early preview</span>
          <h1 className="hero-title">Applications that tell the truth about you.</h1>
          <p className="lede text-lg">
            An assistant that answers each application question from your own career history. It cites its
            sources, asks when it doesn’t know, and never presses submit.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href={demo ? "/dashboard" : "/login"} className="btn btn-primary btn-lg">{demo ? "Open the demo" : "Get started"}</Link>
            <a href="#how" className="btn btn-lg">How it works</a>
          </div>
          <p className="text-sm muted">For Chrome, Edge, Firefox and Safari on Mac.</p>
        </div>
        <AnswerPreview />
      </section>

      <section id="how" className="container mt-20 space-y-8">
        <div className="space-y-2">
          <div className="eyebrow">How it works</div>
          <h2 className="page-title">One good workflow, not fifty autofilled fields</h2>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="card space-y-2">
              <span className="step-num">{i + 1}</span>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="text-sm muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container mt-20 space-y-8">
        <div className="space-y-2">
          <div className="eyebrow">Why you can trust it</div>
          <h2 className="page-title">Built so it can’t quietly misrepresent you</h2>
          <p className="lede">These are enforced in code and covered by automated tests, not just promised in a prompt.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PROMISES.map(([title, body]) => (
            <div key={title} className="card space-y-1">
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container mt-20">
        <div className="card flex flex-wrap items-center justify-between gap-4" style={{ background: "var(--accent-soft)" }}>
          <div>
            <h2 className="serif text-xl font-semibold">Ready to try it on a real application?</h2>
            <p className="text-sm muted">Import your CV, confirm your profile, and open any job application.</p>
          </div>
          <Link href={demo ? "/dashboard" : "/login"} className="btn btn-primary btn-lg">{demo ? "Open the demo" : "Create your profile"}</Link>
        </div>
      </section>
    </>
  );
}
