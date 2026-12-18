import Link from "next/link";
import { Brand } from "@/components/brand";
import { APP_NAME } from "@/lib/brand";
import { isDemo } from "@/lib/demo";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const demo = isDemo();
  return (
    <>
      <header>
        <div className="container flex items-center justify-between py-4">
          <Brand />
          <div className="flex items-center gap-2">
            <Link href={demo ? "/dashboard" : "/login"} className="btn">{demo ? "Open the demo" : "Sign in"}</Link>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer style={{ borderTop: "1px solid var(--line)" }} className="mt-20">
        <div className="container flex flex-wrap justify-between gap-3 py-8 text-sm muted">
          <span>{APP_NAME} · early preview</span>
          <span>Your data is yours: export or delete it any time from Settings.</span>
        </div>
      </footer>
    </>
  );
}
