import { PageHeader } from "@/components/PageHeader";
import { AnnualBillingForm } from "@/components/admin/AnnualBillingForm";
import { PricePlanForm } from "@/components/admin/PricePlanForm";
import { SchoolOverrideForm } from "@/components/admin/SchoolOverrideForm";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getAdminData } from "@/lib/server/queries";
import { annualPeriod, inspectAnnualCheckout } from "@/lib/v2/annual-checkout";
import { annualStatusLabels } from "@/lib/v2/annual-labels";
import { annualAccess } from "@/lib/v2/annual-status";
import { getV2Repository } from "@/lib/v2/repository";
import type { V21SubscriptionStatus } from "@/lib/v2/types";
import { formatXof } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function AnnualBillingAdminPage() {
  const { snapshot } = await getAdminData();
  const repository = getV2Repository();
  const plan = await repository.getPricePlan();
  const settings = await repository.getAnnualBillingSettings();
  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
  const rows = await Promise.all(
    snapshot.schools.map(async (school) => {
      const [v2, activeStudents, override] = await Promise.all([
        repository.getV2Snapshot(school.id),
        repository.countActiveStudents(school.id),
        repository.getSchoolBillingOverride(school.id),
      ]);
      const subscription = v2.subscription;
      const status = (subscription?.status
        ?? v2.school.subscriptionStatus
        ?? "trial") as V21SubscriptionStatus;
      const access = annualAccess({
        status,
        trialEndsAt: subscription?.trialEndsAt ?? v2.school.trialEndsAt ?? null,
        periodEnd: subscription?.periodEnd ?? null,
        today,
        trialDays: settings.trialDays,
        graceDays: settings.graceDays,
        renewalNoticeDays: settings.renewalNoticeDays,
      });
      const label = subscription?.academicYearLabel ?? annualPeriod(today).label;
      const invoice = inspectAnnualCheckout(v2.annualInvoices ?? [], label).invoice;
      const alert = (v2.billingAlerts ?? []).find(
        (item) => !subscription || item.academicYearLabel === subscription.academicYearLabel,
      );

      return {
        school,
        override,
        status: access.status,
        academicYearLabel: subscription?.academicYearLabel
          ?? invoice?.academicYearLabel
          ?? "Non renseignée",
        activeStudents,
        billedStudents: subscription?.billedStudents ?? invoice?.billedStudents ?? null,
        billedAmountXof: subscription?.billedAmountXof ?? invoice?.amountXof ?? null,
        alert: alert
          ? `Effectif réel ${alert.actualStudents} ; tranche facturée ${alert.billedStudents}.`
          : null,
      };
    }),
  );

  return (
    <>
      <PageHeader
        title="Tarification et licence"
        subtitle="Licence unique, maintenance annuelle et exceptions par école"
        backHref="/admin"
      />
      <PricePlanForm plan={plan} />
      <section className="card mt-4">
        <h2 className="font-bold">Abonnements par école</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-ink-muted">
              <tr>
                <th className="py-2 pr-3">École</th>
                <th className="py-2 pr-3">Statut</th>
                <th className="py-2 pr-3">Année scolaire</th>
                <th className="py-2 pr-3">Élèves actifs</th>
                <th className="py-2 pr-3">Élèves facturés</th>
                <th className="py-2 pr-3">Montant figé</th>
                <th className="py-2">Alerte</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.school.id}>
                  <td className="py-2 pr-3 font-semibold">{row.school.name}</td>
                  <td className="py-2 pr-3">{annualStatusLabels[row.status]}</td>
                  <td className="py-2 pr-3">{row.academicYearLabel}</td>
                  <td className="py-2 pr-3">{row.activeStudents}</td>
                  <td className="py-2 pr-3">{row.billedStudents ?? "—"}</td>
                  <td className="py-2 pr-3">
                    {row.billedAmountXof === null ? "Non tarifé" : formatXof(row.billedAmountXof)}
                  </td>
                  <td className="py-2">{row.alert ?? "Aucune"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="mt-4">
        <AnnualBillingForm settings={settings} />
      </div>
      <section className="card mt-4 space-y-3">
        <h2 className="font-bold">Exceptions par école</h2>
        <p className="text-sm text-ink-muted">
          Les champs vides conservent le paramétrage plateforme. Toute exception est tracée dans le journal d’audit avec son motif.
        </p>
        {rows.map(({ school, override }) => (
          <SchoolOverrideForm key={school.id} school={school} override={override} />
        ))}
      </section>
    </>
  );
}
