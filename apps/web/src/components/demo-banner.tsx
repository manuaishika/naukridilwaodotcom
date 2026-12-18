import { isDemo } from "@/lib/demo";
import { DemoReset } from "./demo-reset";

/** Shown on every page in demo mode so nobody mistakes sample data for a real account. */
export function DemoBanner() {
  if (!isDemo()) return null;
  return (
    <div role="note" className="text-sm" style={{ background: "var(--accent-soft)", borderBottom: "1px solid var(--line)" }}>
      <div className="container flex flex-wrap items-center justify-between gap-2 py-2">
        <span>
          <strong>Demo mode.</strong> Sample data for a fictional applicant, reset on restart. AI features are off (no API key).
        </span>
        <DemoReset />
      </div>
    </div>
  );
}
