/** A static illustration of what a reviewed answer looks like. Sample content, not live output. */
export function AnswerPreview() {
  return (
    <figure className="card space-y-3 text-left" aria-label="Example of a reviewed answer">
      <figcaption className="eyebrow">What you review before anything is filled</figcaption>
      <div className="font-semibold">Describe a time you demonstrated leadership.</div>
      <p className="rounded-lg p-3 text-sm" style={{ background: "var(--bg-soft)" }}>
        At Acme Payments I led a team of five engineers migrating the checkout service to Kubernetes, and
        introduced idempotency keys that cut payment failures by 18%.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="conf conf-high">high confidence</span>
        <span className="badge badge-verified">verified</span>
        <span className="muted">Based on: Acme Payments — Senior Engineer</span>
      </div>
      <div className="rounded-lg p-3 text-sm" style={{ border: "1px dashed var(--line)" }}>
        <div className="font-semibold">Tell us about a time you resolved a conflict.</div>
        <p className="muted mt-1">Nothing in your profile covers this, so we’re asking you instead of making something up.</p>
      </div>
      <div className="text-xs muted">Sample content for illustration.</div>
    </figure>
  );
}
