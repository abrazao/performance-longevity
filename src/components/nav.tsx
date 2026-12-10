"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/painel", label: "Painel", icon: "◎" },
  { href: "/treino", label: "Treino", icon: "▤" },
  { href: "/coach", label: "Coach", icon: "✦" },
  { href: "/nutricao", label: "Nutrição", icon: "◍" },
  { href: "/conta", label: "Mais", icon: "≡" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Navegação principal" className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface md:static md:w-56 md:border-r md:border-t-0">
      <p className="hidden px-5 py-6 text-lg font-bold text-primary md:block">PL 50+</p>
      <ul className="flex justify-around md:flex-col md:gap-1 md:px-3">
        {ITEMS.map((i) => {
          const active = path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 min-w-14 flex-col items-center justify-center rounded-xl px-2 text-xs font-semibold md:flex-row md:justify-start md:gap-3 md:px-4 md:text-base ${active ? "text-primary md:bg-surface-2" : "text-muted hover:text-text"}`}
              >
                <span aria-hidden className="text-xl">{i.icon}</span>
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
