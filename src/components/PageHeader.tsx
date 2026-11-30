import Link from "next/link";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  action?: React.ReactNode;
}

export function PageHeader({ title, subtitle, backHref, action }: PageHeaderProps) {
  return (
    <header className="mb-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          {backHref ? (
            <Link href={backHref} className="mb-1 inline-block text-sm font-medium text-brand-600">
              ← Retour
            </Link>
          ) : null}
          <h1 className="font-display text-xl font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-ink-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </header>
  );
}
