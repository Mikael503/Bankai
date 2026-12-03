"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type NavLink = {
  href: string;
  label: string;
  icon: string;
};

const mainLinks: NavLink[] = [
  { href: "/", label: "Accueil", icon: "⌂" },
  { href: "/eleves", label: "Élèves", icon: "☰" },
  { href: "/paiements/nouveau", label: "Paiement", icon: "+" },
  { href: "/retards", label: "Retards", icon: "!" },
  { href: "/rappels", label: "Rappels", icon: "✉" },
];

const moreLinks: NavLink[] = [
  { href: "/envois/apercu", label: "Aperçu des envois", icon: "➤" },
  { href: "/messages", label: "Messages", icon: "◉" },
  { href: "/consentements", label: "Consentements", icon: "✓" },
  { href: "/annees-classes", label: "Années et classes", icon: "▤" },
  { href: "/import", label: "Importer un CSV", icon: "⇧" },
  { href: "/abonnement", label: "Abonnement", icon: "★" },
  { href: "/reglages", label: "Réglages", icon: "⚙" },
];

function isActiveLink(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomNav() {
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sheetOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSheetOpen(false);
        moreButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    sheetRef.current?.focus();
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sheetOpen]);

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]"
        aria-label="Navigation principale"
      >
        <ul className="mx-auto flex max-w-2xl">
          {mainLinks.map((link) => {
            const active = isActiveLink(pathname, link.href);
            return (
              <li key={link.href} className="flex-1">
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                    active ? "bg-brand-50 text-brand-600" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <span className="text-lg leading-none" aria-hidden="true">
                    {link.icon}
                  </span>
                  {link.label}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              ref={moreButtonRef}
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-expanded={sheetOpen}
              aria-haspopup="dialog"
              className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-ink-muted hover:text-ink"
            >
              <span className="text-lg leading-none" aria-hidden="true">
                ⋯
              </span>
              Plus
            </button>
          </li>
        </ul>
      </nav>

      {sheetOpen ? (
        <div
          className="fixed inset-0 z-50 bg-black/40"
          onClick={() => setSheetOpen(false)}
          role="presentation"
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu supplémentaire"
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 max-h-[calc(100vh-120px)] overflow-y-auto rounded-t-3xl border-t border-line bg-card p-4 pb-8 shadow-2xl outline-none"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-ink">Plus</p>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted"
                aria-label="Fermer le menu"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-2">
              {moreLinks.map((link) => {
                const active = isActiveLink(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setSheetOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-12 items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-medium ${
                        active ? "bg-brand-50 text-brand-600" : "bg-card text-ink hover:bg-surface"
                      }`}
                    >
                      <span aria-hidden="true">{link.icon}</span>
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
