import { AppNav } from "@/components/app-nav";
import { Brand } from "@/components/brand";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header style={{ borderBottom: "1px solid var(--line)", background: "var(--bg)" }} className="sticky top-0 z-10">
        <div className="container flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
          <Brand href="/dashboard" />
          <AppNav />
        </div>
      </header>
      <main className="container py-8">{children}</main>
    </>
  );
}
