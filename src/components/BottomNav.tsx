"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Accueil", icon: "⌂" },
  { href: "/eleves", label: "Élèves", icon: "☰" },
  { href: "/paiements/nouveau", label: "Paiement", icon: "+" },
  { href: "/retards", label: "Retards", icon: "!" },
  { href: "/rappels", label: "Rappels", icon: "✉" },
  { href: "/envois/apercu", label: "Envois", icon: "➤" },
  { href: "/messages", label: "Messages", icon: "◉" },
  { href: "/consentements", label: "Accords", icon: "✓" },
  { href: "/abonnement", label: "Abonnement", icon: "★" },
];

export function BottomNav() {
  const pathname = usePathname();
  if (pathname === "/connexion") return null;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-2xl">
        {links.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <li key={link.href} className="flex-1">
              <Link
                href={link.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                  active ? "text-brand-600" : "text-slate-500"
                }`}
              >
                <span className="text-lg leading-none">{link.icon}</span>
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
