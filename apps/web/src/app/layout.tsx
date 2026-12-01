import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Job Application Agent",
  description: "Evidence-backed answers for every job application, from your own career history.",
};

const NAV = [
  ["/dashboard", "Applications"],
  ["/profile", "Profile"],
  ["/import", "Import CV"],
  ["/extension", "Extension"],
  ["/settings", "Settings"],
] as const;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b" style={{ borderColor: "var(--line)" }}>
          <nav className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
            <Link href="/dashboard" className="font-semibold">Job Application Agent</Link>
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="muted hover:underline">{label}</Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
