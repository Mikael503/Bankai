import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { PageHeader } from "@/components/PageHeader";
import { buildStudentRows, computeDashboard } from "@/lib/domain/report";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getSchoolData } from "@/lib/server/queries";
import { capUsage } from "@/lib/v2/cost";
import { alertLabel } from "@/lib/v2/cost-report";
import { readV2Config } from "@/lib/v2/config";
import { daysBetween } from "@/lib/v2/licence";
import { getV2Repository } from "@/lib/v2/repository";
import { droitsParStatut, effectiveStatus } from "@/lib/v2/status-rights";
import { formatFrenchDate, formatXof, paymentMethodLabel, statusClass } from "@/lib/ui";

export const dynamic = "force-dynamic";

const TIME_ZONE = "Africa/Porto-Novo";

export async function DashboardContent() {
  const { session, snapshot } = await getSchoolData();
  const dashboard = computeDashboard(snapshot);
  const v2 = await getV2Repository().getV2Snapshot(snapshot.school.id);
  const today = dateInTimeZone(new Date(), TIME_ZONE);

  const rows = buildStudentRows(snapshot, new Date(), TIME_ZONE);
  const activeRows = rows.filter((row) => row.student.status === "active");
  const rowByStudent = new Map(rows.map((row) => [row.student.id, row]));
  const missingConsent = activeRows.filter((row) => !row.hasConsent).length;

  const monthMessages = v2.outbox.filter(
    (item) => dateInTimeZone(new Date(item.createdAt), TIME_ZONE).slice(0, 7) === today.slice(0, 7),
  );
  const todayMessages = monthMessages.filter(
    (item) => dateInTimeZone(new Date(item.createdAt), TIME_ZONE) === today,
  );
  const usage = capUsage(
    monthMessages.length,
    todayMessages.length,
    v2.messagingSettings.monthlyCap,
    v2.messagingSettings.dailyCap,
  );

  const config = readV2Config();
  const trialEndsAt = snapshot.school.trialEndsAt ?? null;
  const status = effectiveStatus({
    status: snapshot.school.subscriptionStatus,
    trialEndsAt,
    periodEnd: v2.subscription?.periodEnd ?? null,
    today,
    graceDays: v2.platformSettings.graceDays ?? config.graceDays,
  });
  const rights = droitsParStatut(status);
  const trialDaysLeft = trialEndsAt ? Math.max(0, daysBetween(today, trialEndsAt)) : 0;

  const currentYear = snapshot.academicYears.find((year) => year.isCurrent);
  const yearLabel = currentYear?.label ?? "à définir";

  const totalExpected = dashboard.totalExpectedXof;
  const progressPercent =
    totalExpected > 0 ? Math.min(100, Math.round((dashboard.totalCollectedXof / totalExpected) * 100)) : 0;

  const guideSteps = [
    {
      title: "Définir l'année scolaire",
      description: "Choisissez l'année en cours, par exemple 2026-2027.",
      href: "/annees-classes",
      cta: "Définir l'année",
      done: snapshot.academicYears.length > 0,
    },
    {
      title: "Créer vos classes et vos frais",
      description: "Ajoutez les classes, leurs frais et les tranches de paiement.",
      href: "/annees-classes",
      cta: "Créer les classes",
      done: snapshot.classes.length > 0 && snapshot.feeItems.length > 0,
    },
    {
      title: "Importer vos élèves",
      description: "Depuis un fichier Excel ou CSV, avec les parents.",
      href: "/import",
      cta: "Importer un CSV",
      done: snapshot.students.length > 0,
    },
    {
      title: "Enregistrer un premier paiement",
      description: "Le reçu et le solde se calculent tout seuls.",
      href: "/paiements/nouveau",
      cta: "Enregistrer",
      done: snapshot.payments.length > 0,
    },
  ];
  const completedSteps = guideSteps.filter((step) => step.done).length;
  const hasData = activeRows.length > 0 || snapshot.payments.length > 0;

  const actions: Array<{ title: string; description: string; href: string; cta: string }> = [];
  if (dashboard.overdueStudents > 0) {
    actions.push({
      title: `${dashboard.overdueStudents} élève${dashboard.overdueStudents > 1 ? "s" : ""} ${
        dashboard.overdueStudents > 1 ? "ont" : "a"
      } un retard de paiement`,
      description: `${formatXof(dashboard.overdueXof)} à recouvrer.`,
      href: "/retards",
      cta: "Voir les retards",
    });
  }
  if (todayMessages.length > 0) {
    actions.push({
      title: `${todayMessages.length} rappel${todayMessages.length > 1 ? "s" : ""} ${
        todayMessages.length > 1 ? "sont prêts" : "est prêt"
      } à être vérifié${todayMessages.length > 1 ? "s" : ""}`,
      description: "Vous gardez la main avant chaque envoi.",
      href: "/rappels",
      cta: "Rappels du jour",
    });
  }
  if (missingConsent > 0) {
    actions.push({
      title: `${missingConsent} parent${missingConsent > 1 ? "s" : ""} n'${
        missingConsent > 1 ? "ont" : "a"
      } pas encore donné leur accord`,
      description: "Sans accord, aucun message ne peut leur être envoyé.",
      href: "/consentements",
      cta: "Consentements",
    });
  }

  return (
    <>
      <PageHeader
        title={`Bonjour ${session.fullName}`}
        subtitle={`${snapshot.school.name} · Année ${yearLabel}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link className="btn-primary text-xs" href="/paiements/nouveau">
              Enregistrer un paiement
            </Link>
            <span className="md:hidden">
              <LogoutButton />
            </span>
          </div>
        }
      />

      {status === "essai" && trialEndsAt ? (
        <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-ink">
              Période d&apos;essai — {trialDaysLeft} jour{trialDaysLeft > 1 ? "s" : ""} restant
              {trialDaysLeft > 1 ? "s" : ""}
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">Élèves, classes et paiements inclus.</p>
          </div>
          <Link className="btn-secondary text-xs" href="/abonnement">
            Voir mon forfait
          </Link>
        </section>
      ) : status === "lecture_seule" ? (
        <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-late-fg/20 bg-late-bg px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-late-fg">Compte en lecture seule</p>
            <p className="mt-0.5 text-xs text-late-fg/80">
              Consultez et exportez vos données. Activez la licence pour écrire et relancer.
            </p>
          </div>
          <Link className="btn-secondary text-xs" href="/abonnement">
            Activer ma licence
          </Link>
        </section>
      ) : null}

      <section className="card" aria-label="Reste à payer">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-ink-muted">Reste à payer</p>
            <p className="mt-1 font-display text-4xl font-semibold tracking-tight text-ink">
              {formatXof(dashboard.remainingXof)}
            </p>
          </div>
          {totalExpected > 0 ? (
            <p className="text-sm text-ink-muted">{progressPercent} % de l&apos;attendu est déjà encaissé.</p>
          ) : (
            <p className="text-sm text-ink-muted">Vos chiffres apparaîtront ici dès le premier élève.</p>
          )}
        </div>
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-surface"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-label="Part de l'attendu déjà encaissée"
        >
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${progressPercent}%` }} />
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-xl bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Total attendu</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{formatXof(dashboard.totalExpectedXof)}</dd>
          </div>
          <div className="rounded-xl bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Total encaissé</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{formatXof(dashboard.totalCollectedXof)}</dd>
          </div>
          <div className="rounded-xl bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Montant en retard</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{formatXof(dashboard.overdueXof)}</dd>
          </div>
        </dl>
      </section>

      {usage.alert !== "none" ? (
        <div
          className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
            usage.alert === "stop" ? "bg-late-bg text-late-fg" : "bg-partial-bg text-partial-fg"
          }`}
        >
          {alertLabel(usage.alert)} ({usage.percent} %).
        </div>
      ) : null}

      {hasData ? (
        <section className="card mt-4">
          <h2 className="font-bold text-ink">À faire aujourd&apos;hui</h2>
          {actions.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Rien à faire pour le moment.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {actions.map((action) => (
                <li key={action.href} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{action.title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{action.description}</p>
                  </div>
                  <Link className="btn-secondary text-xs" href={action.href}>
                    {action.cta}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="card mt-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-ink">Démarrez en 4 étapes</h2>
            <span className="text-xs font-medium text-ink-muted">{completedSteps} sur 4</span>
          </div>
          <ol className="mt-4 space-y-3">
            {guideSteps.map((step, index) => (
              <li key={step.title} className="flex items-start gap-3">
                <span
                  className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    step.done ? "bg-paid-bg text-paid-fg" : "bg-brand-50 text-brand-600"
                  }`}
                  aria-hidden="true"
                >
                  {step.done ? "✓" : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{step.title}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{step.description}</p>
                </div>
                {!step.done ? (
                  <Link className="btn-secondary text-xs" href={step.href}>
                    {step.cta}
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      )}

      {!rights.peutEnvoyerRelances ? (
        <section className="card mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-ink">Relances WhatsApp</h2>
              <p className="mt-1 text-sm text-ink-muted">
                {status === "lecture_seule"
                  ? "Indisponibles en lecture seule."
                  : "Disponibles après la souscription."}
              </p>
            </div>
            <Link className="btn-secondary text-xs" href="/abonnement">
              Voir mon forfait
            </Link>
          </div>
        </section>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-ink">Retards par classe</h2>
            <Link className="text-xs font-medium text-brand-600 hover:underline" href="/retards">
              Tout voir
            </Link>
          </div>
          {dashboard.lateByClass.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Aucun retard enregistré.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-line text-sm">
                {dashboard.lateByClass.map((row) => (
                  <li key={row.className} className="flex items-center justify-between py-2">
                    <span className="text-ink">
                      {row.className} <span className="text-xs text-ink-muted">({row.students})</span>
                    </span>
                    <strong className="text-ink">{formatXof(row.overdueXof)}</strong>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-muted">Montants en retard, en FCFA.</p>
            </>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-ink">Derniers paiements</h2>
            <Link className="text-xs font-medium text-brand-600 hover:underline" href="/eleves">
              Tous les paiements
            </Link>
          </div>
          {dashboard.recentPayments.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Aucun paiement enregistré.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {dashboard.recentPayments.slice(0, 4).map((payment) => {
                const row = rowByStudent.get(payment.studentId);
                return (
                  <li key={payment.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-ink">
                        {row ? `${row.studentName} · ${row.className}` : "Élève"}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {paymentMethodLabel(payment.method)} · {formatFrenchDate(payment.paidAt)}
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-2">
                      <strong className="text-ink">{formatXof(payment.amountXof)}</strong>
                      {row ? (
                        <span className={`badge ${statusClass(row.balance.status)}`}>{row.balance.status}</span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="card mt-4">
        <h2 className="font-bold text-ink">Raccourcis</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link className="btn-secondary" href="/import">
            Importer un CSV
          </Link>
          <Link className="btn-secondary" href="/annees-classes">
            Années et classes
          </Link>
          <Link className="btn-secondary" href="/envois/apercu">
            Aperçu des envois
          </Link>
          <Link className="btn-secondary" href="/reglages">
            Réglages
          </Link>
        </div>
      </section>
    </>
  );
}
