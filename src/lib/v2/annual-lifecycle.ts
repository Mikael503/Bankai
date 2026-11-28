import { dateInTimeZone } from "@/lib/domain/dates";
import { logStructured } from "@/lib/logger";
import {
  academicYearLabel,
  priceForStudents,
  resolveAnnualSettings,
  shouldWarnBracketChange,
} from "./annual-pricing";
import { annualAccess } from "./annual-status";
import type { AnnualBillingSettings, V2Repository } from "./types";

export interface AnnualCycleResult {
  statusesUpdated: number;
  /** Nombre de factures assurées pour l'année suivante (idempotent). */
  invoicesCreated: number;
  alertsCreated: number;
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/**
 * Cycle quotidien V2.1 : statuts dérivés, facture de renouvellement et alertes
 * de dépassement de tranche. Aucun envoi ni paiement réel n'est déclenché ici.
 */
export async function runAnnualSubscriptionCycle(
  repository: V2Repository,
  settings: AnnualBillingSettings,
  now: Date,
): Promise<AnnualCycleResult> {
  const today = dateInTimeZone(now, "Africa/Porto-Novo");
  const result: AnnualCycleResult = {
    statusesUpdated: 0,
    invoicesCreated: 0,
    alertsCreated: 0,
  };

  for (const subscription of await repository.listSubscriptions()) {
    const access = annualAccess({
      status: subscription.status,
      trialEndsAt: subscription.trialEndsAt,
      periodEnd: subscription.periodEnd,
      today,
      trialDays: settings.trialDays,
      graceDays: settings.graceDays,
      renewalNoticeDays: settings.renewalNoticeDays,
    });

    if (access.status !== subscription.status) {
      await repository.upsertSubscription({
        schoolId: subscription.schoolId,
        academicYearId: subscription.academicYearId,
        academicYearLabel: subscription.academicYearLabel,
        status: access.status,
        trialEndsAt: subscription.trialEndsAt,
        periodStart: subscription.periodStart,
        periodEnd: subscription.periodEnd,
        billedStudents: subscription.billedStudents,
        billedAmountXof: subscription.billedAmountXof,
      });
      result.statusesUpdated += 1;
      logStructured("info", "v2.1.subscription.status", {
        schoolId: subscription.schoolId,
        status: access.status,
      });
    }

    const override = await repository.getSchoolBillingOverride(subscription.schoolId);
    const resolved = resolveAnnualSettings(settings, override);
    const actualStudents = await repository.countActiveStudents(subscription.schoolId);
    const price = priceForStudents({ students: actualStudents, ...resolved });

    if (
      shouldWarnBracketChange({
        billedStudents: subscription.billedStudents,
        actualStudents,
        thresholdPercent: resolved.bracketChangeThresholdPercent,
      })
      && subscription.billedStudents > 0
    ) {
      const recorded = await repository.recordBillingAlert({
        schoolId: subscription.schoolId,
        subscriptionId: subscription.id,
        academicYearLabel: subscription.academicYearLabel,
        kind: "bracket_exceeded",
        billedStudents: subscription.billedStudents,
        actualStudents,
      });
      if (recorded) result.alertsCreated += 1;
    }

    const shouldRenew = access.status === "to_renew" || access.status === "past_due";
    if (shouldRenew) {
      const nextStart = addDays(subscription.periodEnd ?? today, 1);
      const nextEnd = addDays(nextStart, 364);
      const label = academicYearLabel(nextStart, nextEnd);
      const invoice = await repository.createAnnualInvoice({
        schoolId: subscription.schoolId,
        academicYearLabel: label,
        periodStart: nextStart,
        periodEnd: nextEnd,
        amountXof: price.amountXof,
        billedStudents: price.billedStudents,
        unitPriceXof: resolved.pricePerStudentAnnualXof,
        bracketSize: resolved.studentBracketSize,
        prorated: false,
      });
      if (invoice) {
        result.invoicesCreated += 1;
        logStructured("info", "v2.1.invoice.ensured", {
          schoolId: subscription.schoolId,
          academicYearLabel: label,
        });
      }
    }
  }

  return result;
}
