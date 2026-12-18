import type { Metadata, Viewport } from "next";
import { DemoBanner } from "@/components/demo-banner";
import { APP_NAME } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: applications that tell the truth about you`, template: `%s · ${APP_NAME}` },
  description: "An assistant that answers every job application question from your own career history, cites its sources, asks when it doesn't know, and never submits for you.",
};
// DEMO_MODE is a runtime setting, so nothing may be prerendered at build time with it baked in.
export const dynamic = "force-dynamic";
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
