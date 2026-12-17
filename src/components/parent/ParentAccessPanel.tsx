"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitV2Action } from "@/lib/server/v2-actions";
import { formatFrenchDateTime } from "@/lib/ui";

export interface GuardianAccessRow {
  guardianId: string;
  fullName: string;
  phoneLabel: string;
  isPrimary: boolean;
  status: "none" | "active" | "revoked";
  lastUsedAt: string | null;
  phoneValid: boolean;
}

interface GeneratedCode {
  guardianId: string;
  code: string;
  parentUrl: string;
  whatsappUrl: string;
}

export function ParentAccessPanel({ rows }: { rows: GuardianAccessRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedCode | null>(null);
  const [copied, setCopied] = useState(false);

  function generate(guardianId: string) {
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const result = await submitV2Action({ type: "generateParentAccess", guardianId });
      if (!result.ok || !result.parentCode || !result.parentUrl || !result.parentWhatsappUrl) {
        setError(result.error ?? "Génération impossible.");
        return;
      }
      setGenerated({
        guardianId,
        code: result.parentCode,
        parentUrl: result.parentUrl,
        whatsappUrl: result.parentWhatsappUrl,
      });
      router.refresh();
    });
  }

  function revoke(guardianId: string) {
    setError(null);
    setGenerated(null);
    startTransition(async () => {
      const result = await submitV2Action({ type: "revokeParentAccess", guardianId });
      if (!result.ok) {
        setError(result.error ?? "Révocation impossible.");
        return;
      }
      router.refresh();
    });
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setError("Copie impossible : sélectionnez le code à la main.");
    }
  }

  return (
    <section className="card mt-4 space-y-3">
      <div>
        <h2 className="font-bold">Accès parent</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Un code remis à l’école ouvre l’espace parent en lecture seule : soldes, échéances et
          reçus. Le code s’affiche une seule fois ici.
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-late-bg px-3 py-2 text-sm text-late-fg">
          {error}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">Aucun contact parent enregistré pour cet élève.</p>
      ) : (
        <ul className="divide-y divide-line text-sm">
          {rows.map((row) => {
            const code = generated?.guardianId === row.guardianId ? generated : null;
            return (
              <li key={row.guardianId} className="space-y-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {row.fullName}
                      {row.isPrimary ? (
                        <span className="ml-2 text-xs font-normal text-ink-muted">principal</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-ink-muted">{row.phoneLabel}</p>
                  </div>
                  <span
                    className={`badge ${
                      row.status === "active"
                        ? "bg-paid-bg text-paid-fg"
                        : row.status === "revoked"
                          ? "bg-late-bg text-late-fg"
                          : "bg-current-bg text-current-fg"
                    }`}
                  >
                    {row.status === "active"
                      ? "Actif"
                      : row.status === "revoked"
                        ? "Révoqué"
                        : "Aucun code"}
                  </span>
                </div>

                <p className="text-xs text-ink-muted">
                  {row.lastUsedAt
                    ? `Dernière connexion : ${formatFrenchDateTime(row.lastUsedAt, "Africa/Porto-Novo")}`
                    : "Aucune connexion enregistrée."}
                </p>

                {!row.phoneValid ? (
                  <p className="text-xs text-late-fg">
                    Numéro invalide : corrigez la fiche parent avant de générer un code.
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    disabled={pending || !row.phoneValid}
                    onClick={() => generate(row.guardianId)}
                  >
                    {row.status === "none"
                      ? "Générer le code d’accès"
                      : row.status === "revoked"
                        ? "Générer un nouveau code"
                        : "Régénérer"}
                  </button>
                  {row.status === "active" ? (
                    <button
                      type="button"
                      className="btn-danger text-xs"
                      disabled={pending}
                      onClick={() => revoke(row.guardianId)}
                    >
                      Révoquer
                    </button>
                  ) : null}
                </div>

                {code ? (
                  <div className="rounded-2xl border border-brand-500/40 bg-brand-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                      Code à transmettre maintenant
                    </p>
                    <p className="mt-1 font-display text-2xl font-semibold tracking-[0.2em] text-ink">
                      {code.code}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Il ne sera plus affiché après avoir quitté cette page.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() => void copy(code.code)}
                      >
                        {copied ? "Copié" : "Copier"}
                      </button>
                      <a
                        className="btn-primary text-xs"
                        href={code.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Envoyer sur WhatsApp
                      </a>
                      <a
                        className="btn-secondary text-xs"
                        href={code.parentUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ouvrir /parent
                      </a>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
