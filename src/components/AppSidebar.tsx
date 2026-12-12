"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { NavIcon } from "@/components/nav-icons";
import { isActiveLink, navGroups } from "@/components/navigation";

const ROLE_LABELS: Record<string, string> = {
  director: "Direction",
  secretary: "Secrétariat",
  platform_admin: "Administration plateforme",
};

function LogoMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-brand-600" />
      <path
        d="M9 17l5 5 9-11"
        fill="none"
        className="stroke-on-brand"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Menu latéral affiché à partir de 768 px. Sur mobile, il est masqué au profit
 * de `BottomNav` : les deux composants partagent les mêmes définitions.
 */
export function AppSidebar({ email, role }: { email: string; role: string }) {
  const pathname = usePathname();

  return (
    <aside
      data-app-sidebar="true"
      className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-card md:flex print:hidden"
    >
      <Link href="/" className="flex items-center gap-2.5 px-5 py-5 text-ink">
        <LogoMark />
        <span className="font-display text-lg font-semibold tracking-[-0.01em]">SchoolHub</span>
      </Link>

      <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto px-3 pb-4">
        {navGroups.map((group, index) => (
          <div key={group.label} className={index === 0 ? "" : "mt-4"}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.links.map((link) => {
                const active = isActiveLink(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? "bg-brand-50 text-brand-600"
                          : "text-ink hover:bg-surface hover:text-ink"
                      }`}
                    >
                      <NavIcon
                        name={link.icon}
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? "text-brand-600" : "text-ink-muted"
                        }`}
                      />
                      <span className="truncate">{link.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line px-3 py-3">
        <p className="truncate text-xs text-ink-muted" title={email}>
          {email}
        </p>
        <p className="mt-0.5 text-[11px] font-semibold text-ink">
          {ROLE_LABELS[role] ?? "Utilisateur"}
        </p>
        <div className="mt-2 [&>button]:w-full">
          <LogoutButton />
        </div>
      </div>
    </aside>
  );
}
