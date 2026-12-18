import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold no-underline">
      <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg text-sm" style={{ background: "var(--accent)", color: "var(--accent-fg)" }}>✓</span>
      <span className="serif text-lg">{APP_NAME}</span>
    </Link>
  );
}
