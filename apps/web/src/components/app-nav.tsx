"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/dashboard", "Applications"],
  ["/profile", "Profile"],
  ["/import", "Import CV"],
  ["/extension", "Extension"],
  ["/settings", "Settings"],
] as const;

export function AppNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {NAV.map(([href, label]) => (
        <Link key={href} href={href} className="nav-link" aria-current={path.startsWith(href) ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
