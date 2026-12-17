import type { Metadata } from "next";
import { ParentLoginForm } from "@/components/parent/ParentLoginForm";
import { ParentLogoutButton } from "@/components/parent/ParentLogoutButton";
import { dateInTimeZone } from "@/lib/domain/dates";
import { maskPhone } from "@/lib/domain/phone";
import { parentFeatureEnabled, readParentConfig } from "@/lib/parent/config";
import { activeParentAccess, currentParentSession } from "@/lib/parent/session-store";
import { formatFrenchDate, formatXof, paymentMethodLabel, statusClass } from "@/lib/ui";
import { appUrlFromEnv, receiptUrl } from "@/lib/v2/receipt";
import { getV2Repository } from "@/lib/v2/repository";
import type { PaymentMethod } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace parent",
  robots: { index: false, follow: false },
};

/**
 * Espace parent public, en lecture seule. Le cookie signé identifie un accès ;
 * chaque requête revérifie la ligne et ne lit que les élèves de ce numéro.
 */
export default async function ParentPage() {
  const config = readParentConfig();
  const enabled = parentFeatureEnabled(config);
  const session = await currentParentSession(config);
  if (!session) {
    return (
      <div data-parent="true">
        <ParentLoginForm enabled={enabled} />
      </div>
    );
  }

  const repository = getV2Repository();
  const access = await activeParentAccess(session, repository, config.secret);
  if (!access) {
    return (
      <div data-parent="true" className="space-y-4">
        <section className="card">
          <h1 className="font-display text-xl font-semibold text-ink">Accès interrompu</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Cet accès a été révoqué ou remplacé par un nouveau code. Demandez un nouveau code à
            l’école.
          </p>
        </section>
        <ParentLoginForm enabled={enabled} />
      </div>
    );
  }

  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
  const portal = await repository.getParentPortalData({
    schoolId: session.schoolId,
    phoneE164: session.phoneE164,
    today,
  });

  return (
    <div data-parent="true" className="space-y-4">
      <header className="rounded-3xl bg-brand-600 px-5 py-5 text-on-brand">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-on-brand/80">
              Espace parent
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">
              {portal?.school.name ?? "Vos enfants"}
            </h1>
            <p className="mt-1 text-sm text-on-brand/90">
              {maskPhone(session.phoneE164)} · lecture seule
            </p>
          </div>
          <ParentLogoutButton />
        </div>
      </header>

      {!portal || portal.children.length === 0 ? (
        <section className="card">
          <p className="text-sm text-ink-muted">
            Aucun élève n’est rattaché à ce numéro dans cette école. Contactez l’école pour mettre
            à jour votre fiche.
          </p>
        </section>
      ) : (
        portal.children.map((child) => (
          <section key={child.studentId} className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">
                  {child.firstName} {child.lastName}
                </h2>
                <p className="text-sm text-ink-muted">
                  {[child.className || "Classe non renseignée", child.academicYearLabel]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span className={`badge ${statusClass(child.status)}`}>{child.status}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-ink-muted">Reste à payer</p>
                <p className="font-display text-xl font-semibold text-ink">
                  {formatXof(child.balanceXof)}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Payé</p>
                <p className="font-semibold text-ink">{formatXof(child.paidTotalXof)}</p>
              </div>
              <div className="col-span-2">
                <p className="text-ink-muted">Prochaine échéance</p>
                <p className="font-semibold text-ink">
                  {child.nextDue
                    ? `${child.nextDue.label} · ${formatFrenchDate(child.nextDue.dueDate)} · ${formatXof(child.nextDue.amountXof)}`
                    : "Aucune échéance à venir"}
                </p>
              </div>
              {child.overdueXof > 0 ? (
                <div className="col-span-2">
                  <p className="text-ink-muted">En retard</p>
                  <p className="font-semibold text-late-fg">{formatXof(child.overdueXof)}</p>
                </div>
              ) : null}
            </div>

            <div className="border-t border-line pt-3">
              <h3 className="text-sm font-semibold text-ink">Paiements</h3>
              {child.payments.length === 0 ? (
                <p className="mt-2 text-sm text-ink-muted">Aucun paiement enregistré.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-sm">
                  {child.payments.map((payment) => (
                    <li key={payment.id} className="py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-ink">
                            {formatFrenchDate(payment.paidAt)} ·{" "}
                            {paymentMethodLabel(payment.method as PaymentMethod)}
                          </p>
                          {payment.status === "reversed" ? (
                            <p className="text-xs text-late-fg">Paiement annulé par l’école</p>
                          ) : null}
                        </div>
                        <p
                          className={`font-semibold ${
                            payment.status === "reversed" ? "text-ink-muted line-through" : "text-ink"
                          }`}
                        >
                          {formatXof(payment.amountXof)}
                        </p>
                      </div>
                      {payment.receiptToken ? (
                        <a
                          className="mt-1 inline-block text-xs font-semibold text-brand-700 underline"
                          href={receiptUrl(appUrlFromEnv(), payment.receiptToken)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Voir le reçu
                        </a>
                      ) : (
                        <p className="mt-1 text-xs text-ink-muted">
                          Reçu indisponible pour ce paiement.
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))
      )}

      <p className="px-1 text-center text-xs text-ink-muted">
        Seuls les soldes, les échéances, les paiements et les reçus de vos enfants sont affichés. Cet
        espace ne permet aucun paiement ni modification.
      </p>
    </div>
  );
}
