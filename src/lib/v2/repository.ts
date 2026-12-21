import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadDatabase, saveDatabase } from "@/lib/repository/local";
import { createSupabaseRepository } from "@/lib/repository/supabase";

import type { Database } from "@/lib/repository/database";
import type { SchoolSnapshot } from "@/lib/types";
import { buildParentPortal } from "@/lib/parent/portal";
import type { ParentAccess, ParentPortal } from "@/lib/parent/types";
import { readAnnualConfig } from "./annual-config";
import { academicYearLabel } from "./annual-pricing";
import { defaultPricePlan } from "./licence";
import { RECEIPT_NUMBER_PREFIX, receiptNumber, receiptToken } from "./receipt";
import {
  defaultMessagingSettings,
  defaultPlatformSettings,
  type AnnualBillingSettings,
  type AnnualInvoice,
  type BillingAlert,
  type ConsentEvent,
  type EmailLogEntry,
  type GatewayEvent,
  type InboundMessage,
  type MessageEvent,
  type MessageTemplate,
  type MessagingSettings,
  type OutboxMessage,
  type PaymentReceipt,
  type PricePlan,
  type PublicReceipt,
  type SchoolBillingOverride,
  type Subscription,
  type SubscriptionInvoice,
  type V2Repository,
  type V2Snapshot,
} from "./types";

function normalize(db: Database): Database {
  db.messagingSettings ??= [];
  db.templates ??= [];
  db.outbox ??= [];
  db.messageEvents ??= [];
  db.inboundMessages ??= [];
  db.consentEvents ??= [];
  db.invoices ??= [];
  db.gatewayEvents ??= [];
  db.platformSettings ??= defaultPlatformSettings();
  db.rateLimitHits ??= [];
  db.billingOverrides ??= [];
  db.subscriptions ??= [];
  db.annualInvoices ??= [];
  db.billingAlerts ??= [];
  db.pricePlans ??= [];
  db.emailLog ??= [];
  db.paymentReceipts ??= [];
  db.parentAccess ??= [];
  return db;
}

function now(): string {
  return new Date().toISOString();
}

/** Les événements automatiques n'ont pas de compte Auth ; `system` est traduit en NULL SQL. */
export function normalizeAuditUserId(userId: string): string | null {
  return userId === "system" ? null : userId;
}

/** Magasin local (tests) : aucune clé requise, aucun réseau. */
export function createLocalV2Repository(): V2Repository {
  function mutate<T>(change: (db: Database) => T): T {
    const db = normalize(loadDatabase());
    const result = change(db);
    saveDatabase(db);
    return result;
  }

  return {
    async listSchoolIds() {
      return loadDatabase().schools.map((school) => school.id);
    },

    async getV2Snapshot(schoolId: string): Promise<V2Snapshot> {
      const db = normalize(loadDatabase());
      const base: SchoolSnapshot = await createLocalRepositorySnapshot(schoolId);
      return {
        ...base,
        messagingSettings:
          db.messagingSettings!.find((item) => item.schoolId === schoolId)
          ?? defaultMessagingSettings(schoolId),
        templates: db.templates!.filter((item) => item.schoolId === schoolId),
        outbox: db.outbox!.filter((item) => item.schoolId === schoolId),
        messageEvents: db.messageEvents!.filter((item) => item.schoolId === schoolId),
        inboundMessages: db.inboundMessages!.filter((item) => item.schoolId === schoolId),
        consentEvents: db.consentEvents!.filter((item) => item.schoolId === schoolId),
        invoices: db.invoices!.filter((item) => item.schoolId === schoolId),
        gatewayEvents: db.gatewayEvents!.filter(
          (item) => item.schoolId === schoolId || item.schoolId === null,
        ),
        platformSettings: { ...defaultPlatformSettings(), ...db.platformSettings! },
        subscription: structuredClone(
          db.subscriptions!.find((item) => item.schoolId === schoolId) ?? null,
        ),
        annualInvoices: structuredClone(
          db.annualInvoices!.filter((item) => item.schoolId === schoolId),
        ),
        billingAlerts: structuredClone(
          db.billingAlerts!.filter((item) => item.schoolId === schoolId),
        ),
        annualSettings: { ...readAnnualConfig(), ...(db.annualBilling ?? {}) },
        pricePlan: structuredClone(db.pricePlans!.at(-1) ?? defaultPricePlan()),
        emailLog: structuredClone(db.emailLog!.filter((item) => item.schoolId === schoolId)),
      };
    },

    async insertOutbox(message) {
      return mutate((db) => {
        // Double barrière : même en cas d'appel direct, une école en essai ou
        // en lecture seule ne peut pas alimenter la file d'envoi. Seuls les
        // reçus transactionnels échappent à la restriction d'essai.
        const school = db.schools.find((item) => item.id === message.schoolId);
        if (!school) return false;
        const blocked =
          school.subscriptionStatus === "suspended"
          || (school.subscriptionStatus === "trial" && message.ruleKey !== "receipt");
        if (blocked) return false;
        const duplicate = db.outbox!.some(
          (item) =>
            item.schoolId === message.schoolId
            && item.idempotencyKey === message.idempotencyKey,
        );
        if (duplicate) return false;
        const entry: OutboxMessage = {
          ...message,
          id: randomUUID(),
          status: "scheduled",
          providerMessageId: null,
          attempts: 0,
          lastErrorCode: null,
          createdAt: now(),
        };
        db.outbox!.push(entry);
        return true;
      });
    },

    async updateOutbox(key, patch) {
      mutate((db) => {
        const entry = db.outbox!.find(
          (item) => item.idempotencyKey === key || item.id === key,
        );
        if (entry) Object.assign(entry, patch);
      });
    },

    async appendMessageEvent(event) {
      return mutate((db) => {
        if (db.messageEvents!.some((item) => item.providerEventId === event.providerEventId)) {
          return false;
        }
        db.messageEvents!.push({ ...event, id: randomUUID(), receivedAt: now() });
        return true;
      });
    },

    async appendInboundMessage(message) {
      return mutate((db) => {
        const existing = db.inboundMessages!.find(
          (item) => item.providerEventId === message.providerEventId,
        );
        if (existing) return existing;
        const entry: InboundMessage = { ...message, id: randomUUID(), receivedAt: now() };
        db.inboundMessages!.push(entry);
        return entry;
      });
    },

    async recordConsent(event) {
      mutate((db) => {
        db.consentEvents!.push({ ...event, id: randomUUID(), createdAt: now() });
      });
    },

    async updateGuardianConsent(guardianId, consent, date) {
      mutate((db) => {
        const guardian = db.guardians.find((item) => item.id === guardianId);
        if (guardian) {
          guardian.whatsappConsent = consent;
          guardian.consentDate = date;
        }
      });
    },

    async createInvoice(invoice) {
      return mutate((db) => {
        const entry: SubscriptionInvoice = {
          ...invoice,
          id: randomUUID(),
          status: "due",
          gatewayReference: null,
          paidAt: null,
          createdAt: now(),
        };
        db.invoices!.push(entry);
        return entry;
      });
    },

    async markInvoicePaid(input) {
      return mutate((db) => {
        const invoice = db.invoices!.find(
          (item) => item.gatewayReference === input.gatewayReference,
        );
        if (!invoice) return null;
        invoice.status = "paid";
        invoice.paidAt = now();
        return invoice;
      });
    },

    async setInvoiceGatewayReference(invoiceId, reference) {
      mutate((db) => {
        const invoice =
          db.invoices!.find((item) => item.id === invoiceId)
          ?? db.annualInvoices!.find((item) => item.id === invoiceId);
        if (invoice && invoice.status !== "paid") invoice.gatewayReference = reference;
      });
    },

    async appendGatewayEvent(event) {
      return mutate((db) => {
        if (db.gatewayEvents!.some((item) => item.providerEventId === event.providerEventId)) {
          return false;
        }
        db.gatewayEvents!.push({ ...event, id: randomUUID(), processed: false, receivedAt: now() });
        return true;
      });
    },

    async setMessagingSettings(schoolId, patch) {
      mutate((db) => {
        const current =
          db.messagingSettings!.find((item) => item.schoolId === schoolId)
          ?? defaultMessagingSettings(schoolId);
        const updated = { ...current, ...patch, schoolId };
        db.messagingSettings = [
          ...db.messagingSettings!.filter((item) => item.schoolId !== schoolId),
          updated,
        ];
      });
    },

    async setTemplateApproval(templateId, status) {
      mutate((db) => {
        const template = db.templates!.find((item) => item.id === templateId);
        if (template) template.approvalStatus = status;
      });
    },

    async setGlobalSending(enabled) {
      mutate((db) => {
        db.platformSettings!.globalSendingEnabled = enabled;
      });
    },

    async setGraceDays(days) {
      mutate((db) => {
        db.platformSettings!.graceDays = days;
      });
    },

    async setSchoolSubscription(schoolId, status, trialEndsAt) {
      mutate((db) => {
        const school = db.schools.find((item) => item.id === schoolId);
        if (school) {
          school.subscriptionStatus = status;
          school.trialEndsAt = trialEndsAt;
        }
      });
    },

    async consumeRateLimit(key, windowStart, max) {
      return mutate((db) => {
        const hit = db.rateLimitHits!.find(
          (item) => item.key === key && item.windowStart === windowStart,
        );
        if (!hit) {
          db.rateLimitHits!.push({ key, windowStart, count: 1 });
          return true;
        }
        if (hit.count >= max) return false;
        hit.count += 1;
        return true;
      });
    },

    async purgeExpired(input) {
      return mutate((db) => {
        const eventsCutoff = input.now.getTime() - input.eventsDays * 86_400_000;
        const consentCutoff = new Date(input.now);
        consentCutoff.setUTCMonth(consentCutoff.getUTCMonth() - input.consentsMonths);

        const eventsBefore = db.messageEvents!.length + db.gatewayEvents!.length;
        db.messageEvents = db.messageEvents!.filter(
          (item) => Date.parse(item.receivedAt) >= eventsCutoff,
        );
        db.gatewayEvents = db.gatewayEvents!.filter(
          (item) => Date.parse(item.receivedAt) >= eventsCutoff,
        );

        const messagesBefore = db.inboundMessages!.length;
        db.inboundMessages = db.inboundMessages!.filter(
          (item) => Date.parse(item.receivedAt) >= eventsCutoff,
        );

        const consentsBefore = db.consentEvents!.length;
        db.consentEvents = db.consentEvents!.filter(
          (item) => Date.parse(item.createdAt) >= consentCutoff.getTime(),
        );

        return {
          messages: messagesBefore - db.inboundMessages!.length,
          events: eventsBefore - db.messageEvents!.length - db.gatewayEvents!.length,
          consents: consentsBefore - db.consentEvents!.length,
        };
      });
    },

    async appendAudit(entry) {
      mutate((db) => {
        db.auditLog.push({
          ...entry,
          userId: normalizeAuditUserId(entry.userId),
          id: randomUUID(),
          at: now(),
        });
      });
    },

    async getAnnualBillingSettings() {
      const db = normalize(loadDatabase());
      return { ...readAnnualConfig(), ...(db.annualBilling ?? {}) } as AnnualBillingSettings;
    },

    async setAnnualBillingSettings(input) {
      mutate((db) => {
        const before: AnnualBillingSettings = {
          ...readAnnualConfig(),
          ...(db.annualBilling ?? {}),
        };
        const after = { ...before, ...input.patch };
        db.annualBilling = after;
        db.auditLog.push({
          id: randomUUID(),
          schoolId: null,
          userId: normalizeAuditUserId(input.userId),
          action: "billing.platform.update",
          entity: "platform_settings",
          entityId: null,
          details: { before, after },
          at: now(),
        });
      });
    },

    async getSchoolBillingOverride(schoolId) {
      const db = normalize(loadDatabase());
      return structuredClone(
        db.billingOverrides!.find((item) => item.schoolId === schoolId) ?? null,
      );
    },

    async setSchoolBillingOverride(input) {
      mutate((db) => {
        const before =
          db.billingOverrides!.find((item) => item.schoolId === input.schoolId) ?? null;
        const after: SchoolBillingOverride = {
          schoolId: input.schoolId,
          pricePerStudentAnnualXof: input.pricePerStudentAnnualXof,
          studentBracketSize: input.studentBracketSize,
          minimumBracketStudents: input.minimumBracketStudents,
          reason: input.reason,
          createdBy: normalizeAuditUserId(input.userId),
          createdAt: before?.createdAt ?? now(),
        };
        db.billingOverrides = [
          ...db.billingOverrides!.filter((item) => item.schoolId !== input.schoolId),
          after,
        ];
        db.auditLog.push({
          id: randomUUID(),
          schoolId: input.schoolId,
          userId: normalizeAuditUserId(input.userId),
          action: "billing.school_override.set",
          entity: "school_billing_override",
          entityId: input.schoolId,
          details: { before, after, reason: input.reason },
          at: now(),
        });
      });
    },

    async getSubscription(schoolId) {
      const db = normalize(loadDatabase());
      return structuredClone(
        db.subscriptions!.find((item) => item.schoolId === schoolId) ?? null,
      );
    },

    async listSubscriptions() {
      const db = normalize(loadDatabase());
      return structuredClone(db.subscriptions!);
    },

    async upsertSubscription(input) {
      return mutate((db) => {
        const existing = db.subscriptions!.find((item) => item.schoolId === input.schoolId);
        const updated: Subscription = {
          ...input,
          id: existing?.id ?? randomUUID(),
          createdAt: existing?.createdAt ?? now(),
          updatedAt: now(),
        };
        db.subscriptions = [
          ...db.subscriptions!.filter((item) => item.schoolId !== input.schoolId),
          updated,
        ];
        return structuredClone(updated);
      });
    },

    async createAnnualInvoice(input) {
      return mutate((db) => {
        const existing = db.annualInvoices!.find(
          (item) =>
            item.schoolId === input.schoolId
            && (item.invoiceKind ?? "annual") === (input.invoiceKind ?? "annual")
            && item.academicYearLabel === input.academicYearLabel
            && item.status !== "cancelled",
        );
        if (existing) return structuredClone(existing);
        const created: AnnualInvoice = {
          ...input,
          id: randomUUID(),
          status: "due",
          gatewayReference: null,
          paidAt: null,
          refundRequestedAt: null,
          refundedAt: null,
          createdAt: now(),
        };
        db.annualInvoices!.push(created);
        return structuredClone(created);
      });
    },

    async markAnnualInvoicePaid(input) {
      return mutate((db) => {
        const invoice = db.annualInvoices!.find(
          (item) => item.gatewayReference === input.gatewayReference,
        );
        if (!invoice) return null;
        if (invoice.status === "paid") return structuredClone(invoice);
        invoice.status = "paid";
        invoice.paidAt = now();
        return structuredClone(invoice);
      });
    },

    async requestAnnualRefund(invoiceId, userId) {
      return mutate((db) => {
        const invoice = db.annualInvoices!.find((item) => item.id === invoiceId);
        if (!invoice) return null;
        if (!invoice.refundRequestedAt) {
          invoice.refundRequestedAt = now();
          db.auditLog.push({
            id: randomUUID(),
            schoolId: invoice.schoolId,
            userId: normalizeAuditUserId(userId),
            action: "billing.refund.requested",
            entity: "subscription_invoice",
            entityId: invoice.id,
            details: {
              amountXof: invoice.amountXof,
              academicYearLabel: invoice.academicYearLabel,
            },
            at: now(),
          });
        }
        return structuredClone(invoice);
      });
    },

    async recordBillingAlert(input) {
      return mutate((db) => {
        const duplicate = db.billingAlerts!.some(
          (item) =>
            item.subscriptionId === input.subscriptionId
            && item.academicYearLabel === input.academicYearLabel
            && item.kind === input.kind,
        );
        if (duplicate) return false;
        db.billingAlerts!.push({ ...input, id: randomUUID(), createdAt: now() });
        return true;
      });
    },

    async countActiveStudents(schoolId) {
      const db = normalize(loadDatabase());
      return db.students.filter(
        (item) => item.schoolId === schoolId && item.status === "active",
      ).length;
    },

    async getPricePlan() {
      const db = normalize(loadDatabase());
      return structuredClone(db.pricePlans!.at(-1) ?? defaultPricePlan());
    },

    async createPricePlanVersion(input) {
      return mutate((db) => {
        const version = (db.pricePlans!.at(-1)?.version ?? 0) + 1;
        const plan: PricePlan = {
          id: randomUUID(),
          code: "licence",
          version,
          licenceXof: input.licenceXof,
          maintenanceXof: input.maintenanceXof,
          maintenancePeriodMonths: input.maintenancePeriodMonths,
          effectiveFrom: now().slice(0, 10),
          retiredAt: null,
        };
        db.pricePlans!.push(plan);
        db.auditLog.push({
          id: randomUUID(),
          schoolId: null,
          userId: normalizeAuditUserId(input.userId),
          action: "price_plan.create",
          entity: "price_plan",
          entityId: plan.id,
          details: {
            version: plan.version,
            licenceXof: plan.licenceXof,
            maintenanceXof: plan.maintenanceXof,
          },
          at: now(),
        });
        return structuredClone(plan);
      });
    },

    async setLicencePaid(input) {
      mutate((db) => {
        const school = db.schools.find((item) => item.id === input.schoolId);
        if (!school) return;
        school.licencePaidAt = input.paidAt;
        school.maintenanceDueAt = input.maintenanceDueAt;
        school.deletionMarkedAt = null;
        school.subscriptionStatus = "active";
      });
    },

    async setSchoolDeletionMarkedAt(schoolId, date) {
      mutate((db) => {
        const school = db.schools.find((item) => item.id === schoolId);
        if (school) school.deletionMarkedAt = date;
      });
    },

    async setSchoolTrialEndsAt(schoolId, date) {
      mutate((db) => {
        const school = db.schools.find((item) => item.id === schoolId);
        if (school) school.trialEndsAt = date;
      });
    },

    async claimEmail(schoolId, type) {
      return mutate((db) => {
        const exists = db.emailLog!.some(
          (item) => item.schoolId === schoolId && item.type === type,
        );
        if (exists) return false;
        db.emailLog!.push({
          id: randomUUID(),
          schoolId,
          type,
          status: "pending",
          providerMessageId: null,
          sentAt: null,
          createdAt: now(),
        });
        return true;
      });
    },

    async markEmailSent(schoolId, type, providerMessageId) {
      mutate((db) => {
        const entry = db.emailLog!.find(
          (item) => item.schoolId === schoolId && item.type === type,
        );
        if (!entry) return;
        entry.status = "sent";
        entry.sentAt = now();
        entry.providerMessageId = providerMessageId;
      });
    },

    async releaseEmailClaim(schoolId, type) {
      mutate((db) => {
        db.emailLog = db.emailLog!.filter(
          (item) => !(item.schoolId === schoolId && item.type === type),
        );
      });
    },

    async listEmailLog(schoolId) {
      const db = normalize(loadDatabase());
      return structuredClone(db.emailLog!.filter((item) => item.schoolId === schoolId));
    },

    async ensurePaymentReceipt({ schoolId, paymentId, year }) {
      return mutate((db) => {
        const existing = db.paymentReceipts!.find((item) => item.paymentId === paymentId);
        if (existing) return existing.schoolId === schoolId ? structuredClone(existing) : null;
        const payment = db.payments.find(
          (item) => item.id === paymentId && item.schoolId === schoolId,
        );
        if (!payment) return null;
        const prefix = `${RECEIPT_NUMBER_PREFIX}-${year}-`;
        const sequence = db.paymentReceipts!.filter(
          (item) => item.schoolId === schoolId && item.number.startsWith(prefix),
        ).length + 1;
        const entry: PaymentReceipt = {
          id: randomUUID(),
          schoolId,
          paymentId,
          token: receiptToken(),
          number: receiptNumber(year, sequence),
          createdAt: now(),
        };
        db.paymentReceipts!.push(entry);
        return structuredClone(entry);
      });
    },

    async getPublicReceipt(token) {
      const db = normalize(loadDatabase());
      return buildLocalPublicReceipt(db, token);
    },

    async listPaymentReceipts(schoolId) {
      const db = normalize(loadDatabase());
      return structuredClone(
        db.paymentReceipts!.filter((item) => item.schoolId === schoolId),
      );
    },

    async listParentAccess(schoolId) {
      const db = normalize(loadDatabase());
      return structuredClone(
        db.parentAccess!.filter((item) => item.schoolId === schoolId),
      );
    },

    async listParentAccessByPhone(phoneE164) {
      const db = normalize(loadDatabase());
      return structuredClone(
        db.parentAccess!.filter((item) => item.phoneE164 === phoneE164),
      );
    },

    async getParentAccessById(accessId) {
      const db = normalize(loadDatabase());
      const entry = db.parentAccess!.find((item) => item.id === accessId);
      return entry ? structuredClone(entry) : null;
    },

    async upsertParentAccessCode({
      schoolId,
      guardianId,
      phoneE164,
      codeHash,
      codeFingerprint,
    }) {
      return mutate((db) => {
        const guardian = db.guardians.find(
          (item) => item.id === guardianId && item.schoolId === schoolId,
        );
        if (!guardian) return null;
        // L'empreinte porte l'unicité : deux contacts ne partagent jamais un code.
        const duplicate = db.parentAccess!.find(
          (item) =>
            item.codeFingerprint === codeFingerprint && item.guardianId !== guardianId,
        );
        if (duplicate) return null;

        const existing = db.parentAccess!.find(
          (item) => item.schoolId === schoolId && item.guardianId === guardianId,
        );
        if (existing) {
          existing.phoneE164 = phoneE164;
          existing.codeHash = codeHash;
          existing.codeFingerprint = codeFingerprint;
          existing.revokedAt = null;
          existing.failedAttempts = 0;
          existing.lockedUntil = null;
          return structuredClone(existing);
        }
        const entry: ParentAccess = {
          id: randomUUID(),
          schoolId,
          guardianId,
          phoneE164,
          codeHash,
          codeFingerprint,
          createdAt: now(),
          revokedAt: null,
          lastUsedAt: null,
          failedAttempts: 0,
          lockedUntil: null,
        };
        db.parentAccess!.push(entry);
        return structuredClone(entry);
      });
    },

    async revokeParentAccess({ schoolId, guardianId }) {
      return mutate((db) => {
        const entry = db.parentAccess!.find(
          (item) => item.schoolId === schoolId && item.guardianId === guardianId,
        );
        if (!entry) return null;
        entry.revokedAt = now();
        entry.lockedUntil = null;
        entry.failedAttempts = 0;
        return structuredClone(entry);
      });
    },

    async updateParentAccessState({ accessId, failedAttempts, lockedUntil, lastUsedAt }) {
      mutate((db) => {
        const entry = db.parentAccess!.find((item) => item.id === accessId);
        if (!entry) return;
        entry.failedAttempts = failedAttempts;
        entry.lockedUntil = lockedUntil;
        entry.lastUsedAt = lastUsedAt;
      });
    },

    async getParentPortalData({ schoolId, phoneE164, today }) {
      const db = normalize(loadDatabase());
      return buildLocalParentPortal(db, { schoolId, phoneE164, today });
    },
  };
}

/** Import différé pour éviter un cycle avec le fabriqueur de repository local. */
async function createLocalRepositorySnapshot(schoolId: string): Promise<SchoolSnapshot> {
  const { createLocalRepository } = await import("@/lib/repository/local");
  return createLocalRepository().getSnapshot(schoolId);
}

/** Assemble le reçu public depuis le magasin local, sans exposer le reste de l'école. */
function buildLocalPublicReceipt(db: Database, token: string): PublicReceipt | null {
  const receipt = db.paymentReceipts!.find((item) => item.token === token);
  if (!receipt) return null;
  const payment = db.payments.find((item) => item.id === receipt.paymentId);
  if (!payment) return null;
  const student = db.students.find((item) => item.id === payment.studentId);
  if (!student) return null;
  const school = db.schools.find((item) => item.id === receipt.schoolId);
  if (!school) return null;
  const schoolClass = db.classes.find((item) => item.id === student.classId);

  return {
    receipt: structuredClone(receipt),
    school: {
      name: school.name,
      city: school.city,
      phone: school.phone,
      directorName: school.directorName ?? null,
    },
    student: { firstName: student.firstName, lastName: student.lastName },
    className: schoolClass?.name ?? "",
    payment: {
      amountXof: payment.amountXof,
      paidAt: payment.paidAt,
      method: payment.method,
      reference: payment.reference,
      status: payment.status,
    },
    balanceInput: {
      installments: db.installments
        .filter((item) => item.studentId === student.id)
        .map((item) => ({ amountXof: item.amountXof, dueDate: item.dueDate })),
      adjustments: db.adjustments
        .filter((item) => item.studentId === student.id)
        .map((item) => ({ amountXof: item.amountXof })),
      payments: db.payments
        .filter((item) => item.studentId === student.id)
        .map((item) => ({ amountXof: item.amountXof, status: item.status })),
    },
  };
}

/** Portail parent local (tests et démonstration) : filtre école + numéro. */
function buildLocalParentPortal(
  db: Database,
  input: { schoolId: string; phoneE164: string; today: string },
): ParentPortal | null {
  const school = db.schools.find((item) => item.id === input.schoolId);
  if (!school) return null;

  const guardianLinks = db.guardians.filter(
    (item) => item.schoolId === input.schoolId && item.phoneE164 === input.phoneE164,
  );
  const studentIds = new Set(guardianLinks.map((item) => item.studentId));
  const students = db.students.filter(
    (item) => item.schoolId === input.schoolId && studentIds.has(item.id),
  );
  if (students.length === 0) return null;

  const ids = new Set(students.map((item) => item.id));
  const years = db.academicYears.filter((item) => item.schoolId === input.schoolId);
  const currentYear = years.find((item) => item.isCurrent) ?? years.at(-1);

  const installments = db.installments.filter((item) => ids.has(item.studentId));
  const adjustments = db.adjustments.filter((item) => ids.has(item.studentId));
  const payments = db.payments.filter((item) => ids.has(item.studentId));
  const paymentIds = new Set(payments.map((item) => item.id));

  return buildParentPortal({
    school: { name: school.name, city: school.city, phone: school.phone },
    students: students.map((item) => ({
      id: item.id,
      firstName: item.firstName,
      lastName: item.lastName,
      classId: item.classId,
    })),
    classes: db.classes
      .filter((item) => item.schoolId === input.schoolId)
      .map((item) => ({ id: item.id, name: item.name })),
    academicYearLabel: currentYear?.label ?? "",
    installments: installments.map((item) => ({
      studentId: item.studentId,
      label: item.label,
      dueDate: item.dueDate,
      amountXof: item.amountXof,
      position: item.position,
    })),
    adjustments: adjustments.map((item) => ({
      studentId: item.studentId,
      amountXof: item.amountXof,
    })),
    payments: payments.map((item) => ({
      id: item.id,
      studentId: item.studentId,
      paidAt: item.paidAt,
      amountXof: item.amountXof,
      method: item.method,
      status: item.status,
      reference: item.reference,
    })),
    receipts: db.paymentReceipts!
      .filter((item) => paymentIds.has(item.paymentId))
      .map((item) => ({ paymentId: item.paymentId, token: item.token })),
    today: input.today,
  });
}

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Clé service_role manquante pour la V2.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type Row = Record<string, unknown>;
const str = (row: Row, key: string): string => String(row[key] ?? "");
const nullableStr = (row: Row, key: string): string | null =>
  row[key] == null ? null : String(row[key]);
const num = (row: Row, key: string): number => Number(row[key] ?? 0);
const numOr = (row: Row, key: string, fallback: number): number =>
  row[key] == null ? fallback : num(row, key);
const nullableNum = (row: Row, key: string): number | null =>
  row[key] == null ? null : num(row, key);
const bool = (row: Row, key: string): boolean => row[key] === true;

interface AuditInput {
  schoolId: string | null;
  userId: string;
  action: string;
  entity: string;
  entityId: string | null;
  details: Record<string, unknown>;
}

async function insertAudit(db: SupabaseClient, entry: AuditInput): Promise<void> {
  await db
    .from("audit_log")
    .insert({
      school_id: entry.schoolId,
      user_id: normalizeAuditUserId(entry.userId),
      action: entry.action,
      entity: entry.entity,
      entity_id: entry.entityId,
      details: entry.details,
    })
    .throwOnError();
}

function messagingRow(row: Row): MessagingSettings {
  return {
    schoolId: str(row, "school_id"),
    autoEnabled: bool(row, "auto_enabled"),
    sendHour: num(row, "send_hour"),
    quietHoursStart: num(row, "quiet_hours_start"),
    quietHoursEnd: num(row, "quiet_hours_end"),
    dailyCap: num(row, "daily_cap"),
    monthlyCap: num(row, "monthly_cap"),
  };
}

function templateRow(row: Row): MessageTemplate {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    ruleKey: str(row, "rule_key") as MessageTemplate["ruleKey"],
    providerTemplateName: str(row, "provider_template_name"),
    language: str(row, "language"),
    variables: Array.isArray(row.variables) ? (row.variables as string[]) : [],
    approvalStatus: str(row, "approval_status") as MessageTemplate["approvalStatus"],
    createdAt: str(row, "created_at"),
  };
}

function outboxRow(row: Row): OutboxMessage {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    studentId: str(row, "student_id"),
    guardianId: str(row, "guardian_id"),
    installmentId: nullableStr(row, "installment_id"),
    ruleKey: str(row, "rule_key") as OutboxMessage["ruleKey"],
    idempotencyKey: str(row, "idempotency_key"),
    scheduledFor: str(row, "scheduled_for"),
    status: str(row, "status") as OutboxMessage["status"],
    providerMessageId: nullableStr(row, "provider_message_id"),
    attempts: num(row, "attempts"),
    lastErrorCode: nullableStr(row, "last_error_code"),
    costEstimateXof: num(row, "cost_estimate_xof"),
    messageText: str(row, "message_text"),
    phoneE164: str(row, "phone_e164"),
    createdAt: str(row, "created_at"),
  };
}

function annualSettingsRow(row: Row): AnnualBillingSettings {
  const defaults = readAnnualConfig();
  return {
    pricePerStudentAnnualXof: numOr(
      row,
      "price_per_student_annual_xof",
      defaults.pricePerStudentAnnualXof,
    ),
    studentBracketSize: numOr(row, "student_bracket_size", defaults.studentBracketSize),
    minimumBracketStudents: numOr(
      row,
      "minimum_bracket_students",
      defaults.minimumBracketStudents,
    ),
    bracketChangeThresholdPercent: numOr(
      row,
      "bracket_change_threshold_percent",
      defaults.bracketChangeThresholdPercent,
    ),
    trialDays: numOr(row, "trial_days", defaults.trialDays),
    refundDays: numOr(row, "refund_days", defaults.refundDays),
    graceDays: numOr(row, "grace_days", defaults.graceDays),
    renewalNoticeDays: numOr(row, "renewal_notice_days", defaults.renewalNoticeDays),
  };
}

function overrideRow(row: Row): SchoolBillingOverride {
  return {
    schoolId: str(row, "school_id"),
    pricePerStudentAnnualXof: nullableNum(row, "price_per_student_annual_xof"),
    studentBracketSize: nullableNum(row, "student_bracket_size"),
    minimumBracketStudents: nullableNum(row, "minimum_bracket_students"),
    reason: str(row, "reason"),
    createdBy: nullableStr(row, "created_by"),
    createdAt: str(row, "created_at"),
  };
}

function subscriptionRow(row: Row): Subscription {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    academicYearId: nullableStr(row, "academic_year_id"),
    academicYearLabel: str(row, "academic_year_label"),
    status: str(row, "status") as Subscription["status"],
    trialEndsAt: nullableStr(row, "trial_ends_at"),
    periodStart: nullableStr(row, "period_start"),
    periodEnd: nullableStr(row, "period_end"),
    billedStudents: num(row, "billed_students"),
    billedAmountXof: num(row, "billed_amount_xof"),
    createdAt: str(row, "created_at"),
    updatedAt: str(row, "updated_at"),
  };
}

function annualInvoiceRow(row: Row): AnnualInvoice {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    periodStart: str(row, "period_start"),
    periodEnd: str(row, "period_end"),
    amountXof: num(row, "amount_xof"),
    status: str(row, "status") as AnnualInvoice["status"],
    gatewayReference: nullableStr(row, "gateway_reference"),
    paidAt: nullableStr(row, "paid_at"),
    createdAt: str(row, "created_at"),
    academicYearLabel: str(row, "academic_year_label"),
    billedStudents: num(row, "billed_students"),
    unitPriceXof: num(row, "unit_price_xof"),
    bracketSize: num(row, "bracket_size"),
    prorated: bool(row, "prorated"),
    refundRequestedAt: nullableStr(row, "refund_requested_at"),
    refundedAt: nullableStr(row, "refunded_at"),
    invoiceKind: (nullableStr(row, "invoice_kind") ?? "annual") as AnnualInvoice["invoiceKind"],
    planId: nullableStr(row, "plan_id"),
    planVersion: row.plan_version === undefined ? null : numOr(row, "plan_version", 0),
  };
}

function pricePlanRow(row: Row): PricePlan {
  return {
    id: str(row, "id"),
    code: str(row, "code"),
    version: num(row, "version"),
    licenceXof: num(row, "licence_xof"),
    maintenanceXof: num(row, "maintenance_xof"),
    maintenancePeriodMonths: num(row, "maintenance_period_months"),
    effectiveFrom: str(row, "effective_from"),
    retiredAt: nullableStr(row, "retired_at"),
  };
}

function emailLogRow(row: Row): EmailLogEntry {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    type: str(row, "type") as EmailLogEntry["type"],
    status: str(row, "status") as EmailLogEntry["status"],
    providerMessageId: nullableStr(row, "provider_message_id"),
    sentAt: nullableStr(row, "sent_at"),
    createdAt: str(row, "created_at"),
  };
}

function receiptRow(row: Row): PaymentReceipt {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    paymentId: str(row, "payment_id"),
    token: str(row, "token"),
    number: str(row, "number"),
    createdAt: str(row, "created_at"),
  };
}

function parentAccessRow(row: Row): ParentAccess {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    guardianId: str(row, "guardian_id"),
    phoneE164: str(row, "phone_e164"),
    codeHash: str(row, "code_hash"),
    codeFingerprint: str(row, "code_fingerprint"),
    createdAt: str(row, "created_at"),
    revokedAt: nullableStr(row, "revoked_at"),
    lastUsedAt: nullableStr(row, "last_used_at"),
    failedAttempts: num(row, "failed_attempts"),
    lockedUntil: nullableStr(row, "locked_until"),
  };
}

function alertRow(row: Row): BillingAlert {
  return {
    id: str(row, "id"),
    schoolId: str(row, "school_id"),
    subscriptionId: str(row, "subscription_id"),
    academicYearLabel: str(row, "academic_year_label"),
    kind: "bracket_exceeded",
    billedStudents: num(row, "billed_students"),
    actualStudents: num(row, "actual_students"),
    createdAt: str(row, "created_at"),
  };
}

/** Implémentation Supabase : service_role côté serveur uniquement, RLS V1 conservée. */
export function createSupabaseV2Repository(): V2Repository {
  const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  return {
    async listSchoolIds() {
      const db = serviceClient();
      const { data, error } = await db.from("schools").select("id").throwOnError();
      if (error) throw error;
      return (data ?? []).map((row) => str(row as Row, "id"));
    },

    async getV2Snapshot(schoolId) {
      const db = serviceClient();
      const base = await createSupabaseRepository(serviceKey()).getSnapshot(schoolId);
      const [settings, templates, outbox, events, inbound, consents, invoices, gatewayEvents, platform, subscription, annualInvoices, alerts, pricePlans, emailLog] =
        await Promise.all([
          db.from("school_messaging_settings").select("*").eq("school_id", schoolId).maybeSingle(),
          db.from("message_templates").select("*").eq("school_id", schoolId),
          db.from("outbox_messages").select("*").eq("school_id", schoolId),
          db.from("message_events").select("*").eq("school_id", schoolId),
          db.from("inbound_messages").select("*").eq("school_id", schoolId),
          db.from("consent_events").select("*").eq("school_id", schoolId),
          db.from("subscription_invoices").select("*").eq("school_id", schoolId).eq("is_annual", false),
          db.from("gateway_events").select("*").or(`school_id.eq.${schoolId},school_id.is.null`),
          db.from("platform_settings").select("*").single(),
          db.from("subscriptions").select("*").eq("school_id", schoolId).maybeSingle(),
          db.from("subscription_invoices").select("*").eq("school_id", schoolId).eq("is_annual", true),
          db.from("subscription_alerts").select("*").eq("school_id", schoolId),
          db.from("price_plans").select("*").eq("code", "licence").order("version", { ascending: false }).limit(1),
          db.from("email_log").select("*").eq("school_id", schoolId),
        ]);

      return {
        ...base,
        messagingSettings: settings.data
          ? messagingRow(settings.data as Row)
          : defaultMessagingSettings(schoolId),
        templates: (templates.data ?? []).map((row) => templateRow(row as Row)),
        outbox: (outbox.data ?? []).map((row) => outboxRow(row as Row)),
        messageEvents: (events.data ?? []).map((row): MessageEvent => ({
          id: str(row as Row, "id"),
          schoolId: str(row as Row, "school_id"),
          outboxMessageId: str(row as Row, "outbox_message_id"),
          providerEventId: str(row as Row, "provider_event_id"),
          eventType: str(row as Row, "event_type") as MessageEvent["eventType"],
          errorCode: nullableStr(row as Row, "error_code"),
          receivedAt: str(row as Row, "received_at"),
        })),
        inboundMessages: (inbound.data ?? []).map((row): InboundMessage => ({
          id: str(row as Row, "id"),
          schoolId: str(row as Row, "school_id"),
          guardianId: str(row as Row, "guardian_id"),
          providerEventId: str(row as Row, "provider_event_id"),
          body: str(row as Row, "body"),
          isOptOut: bool(row as Row, "is_opt_out"),
          receivedAt: str(row as Row, "received_at"),
        })),
        consentEvents: (consents.data ?? []).map((row): ConsentEvent => ({
          id: str(row as Row, "id"),
          schoolId: str(row as Row, "school_id"),
          guardianId: str(row as Row, "guardian_id"),
          action: str(row as Row, "action") as ConsentEvent["action"],
          source: str(row as Row, "source") as ConsentEvent["source"],
          recordedBy: str(row as Row, "recorded_by"),
          createdAt: str(row as Row, "created_at"),
        })),
        invoices: (invoices.data ?? []).map((row): SubscriptionInvoice => ({
          id: str(row as Row, "id"),
          schoolId: str(row as Row, "school_id"),
          periodStart: str(row as Row, "period_start"),
          periodEnd: str(row as Row, "period_end"),
          amountXof: num(row as Row, "amount_xof"),
          status: str(row as Row, "status") as SubscriptionInvoice["status"],
          gatewayReference: nullableStr(row as Row, "gateway_reference"),
          paidAt: nullableStr(row as Row, "paid_at"),
          createdAt: str(row as Row, "created_at"),
        })),
        gatewayEvents: (gatewayEvents.data ?? []).map((row): GatewayEvent => ({
          id: str(row as Row, "id"),
          schoolId: nullableStr(row as Row, "school_id"),
          invoiceId: nullableStr(row as Row, "invoice_id"),
          providerEventId: str(row as Row, "provider_event_id"),
          eventType: str(row as Row, "event_type"),
          processed: bool(row as Row, "processed"),
          receivedAt: str(row as Row, "received_at"),
        })),
        platformSettings: platform.data
          ? {
              globalSendingEnabled: bool(platform.data as Row, "global_sending_enabled"),
              messageRateXof: num(platform.data as Row, "message_rate_xof"),
              graceDays: numOr(platform.data as Row, "grace_days", 7),
            }
          : defaultPlatformSettings(),
        subscription: subscription.data
          ? subscriptionRow(subscription.data as Row)
          : null,
        annualInvoices: (annualInvoices.data ?? []).map((row) => annualInvoiceRow(row as Row)),
        billingAlerts: (alerts.data ?? []).map((row) => alertRow(row as Row)),
        annualSettings: platform.data
          ? annualSettingsRow(platform.data as Row)
          : readAnnualConfig(),
        pricePlan: pricePlans.data?.[0]
          ? pricePlanRow(pricePlans.data[0] as Row)
          : defaultPricePlan(),
        emailLog: (emailLog.data ?? []).map((row) => emailLogRow(row as Row)),
      };
    },

    async insertOutbox(message) {
      const db = serviceClient();
      // Double barrière avec le trigger SQL : l'essai et la lecture seule
      // n'alimentent jamais la file d'envoi, sauf les reçus transactionnels.
      const school = await db
        .from("schools")
        .select("subscription_status")
        .eq("id", message.schoolId)
        .maybeSingle();
      const status = school.data?.subscription_status;
      if (status === "suspended" || (status === "trial" && message.ruleKey !== "receipt")) return false;
      const { data, error } = await db
        .from("outbox_messages")
        .upsert(
          {
            school_id: message.schoolId,
            student_id: message.studentId,
            guardian_id: message.guardianId,
            installment_id: message.installmentId,
            rule_key: message.ruleKey,
            idempotency_key: message.idempotencyKey,
            scheduled_for: message.scheduledFor,
            status: "scheduled",
            cost_estimate_xof: message.costEstimateXof,
            message_text: message.messageText,
            phone_e164: message.phoneE164,
          },
          { onConflict: "school_id,idempotency_key", ignoreDuplicates: true },
        )
        .select("id")
        .maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },

    async updateOutbox(key, patch) {
      const db = serviceClient();
      const column = key.includes("|") ? "idempotency_key" : "id";
      const columns: Record<string, string> = {
        status: "status",
        providerMessageId: "provider_message_id",
        attempts: "attempts",
        lastErrorCode: "last_error_code",
        scheduledFor: "scheduled_for",
      };
      const values: Row = {};
      for (const [name, value] of Object.entries(patch)) {
        const columnName = columns[name];
        if (columnName) values[columnName] = value;
      }
      if (Object.keys(values).length === 0) return;
      await db.from("outbox_messages").update(values).eq(column, key).throwOnError();
    },

    async appendMessageEvent(event) {
      const db = serviceClient();
      const { data, error } = await db
        .from("message_events")
        .upsert(
          {
            school_id: event.schoolId,
            outbox_message_id: event.outboxMessageId,
            provider_event_id: event.providerEventId,
            event_type: event.eventType,
            error_code: event.errorCode,
          },
          { onConflict: "provider_event_id", ignoreDuplicates: true },
        )
        .select("id")
        .maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },

    async appendInboundMessage(message) {
      const db = serviceClient();
      const { data, error } = await db
        .from("inbound_messages")
        .upsert(
          {
            school_id: message.schoolId,
            guardian_id: message.guardianId,
            provider_event_id: message.providerEventId,
            body: message.body,
            is_opt_out: message.isOptOut,
          },
          { onConflict: "provider_event_id", ignoreDuplicates: true },
        )
        .select("*")
        .maybeSingle();
      if (error) throw error;
      let row = data as Row | null;
      if (!row) {
        const existing = await db
          .from("inbound_messages")
          .select("*")
          .eq("provider_event_id", message.providerEventId)
          .maybeSingle();
        row = existing.data as Row | null;
      }
      if (!row) throw new Error("Message entrant introuvable après insertion.");
      return {
        id: str(row, "id"),
        schoolId: str(row, "school_id"),
        guardianId: str(row, "guardian_id"),
        providerEventId: str(row, "provider_event_id"),
        body: str(row, "body"),
        isOptOut: bool(row, "is_opt_out"),
        receivedAt: str(row, "received_at"),
      };
    },

    async recordConsent(event) {
      const db = serviceClient();
      await db
        .from("consent_events")
        .insert({
          school_id: event.schoolId,
          guardian_id: event.guardianId,
          action: event.action,
          source: event.source,
          recorded_by: event.recordedBy,
        })
        .throwOnError();
    },

    async updateGuardianConsent(guardianId, consent, date) {
      const db = serviceClient();
      await db
        .from("guardians")
        .update({ whatsapp_consent: consent, consent_date: date })
        .eq("id", guardianId)
        .throwOnError();
    },

    async createInvoice(invoice) {
      const db = serviceClient();
      const { data, error } = await db
        .from("subscription_invoices")
        .insert({
          school_id: invoice.schoolId,
          academic_year_label: academicYearLabel(invoice.periodStart, invoice.periodEnd),
          period_start: invoice.periodStart,
          period_end: invoice.periodEnd,
          amount_xof: invoice.amountXof,
          status: "due",
          is_annual: false,
        })
        .select("*")
        .single()
        .throwOnError();
      if (error) throw error;
      const row = data as Row;
      return {
        id: str(row, "id"),
        schoolId: str(row, "school_id"),
        periodStart: str(row, "period_start"),
        periodEnd: str(row, "period_end"),
        amountXof: num(row, "amount_xof"),
        status: "due",
        gatewayReference: null,
        paidAt: null,
        createdAt: str(row, "created_at"),
      };
    },

    async markInvoicePaid(input) {
      const db = serviceClient();
      const { data: invoice } = await db
        .from("subscription_invoices")
        .select("*")
        .eq("gateway_reference", input.gatewayReference)
        .maybeSingle();
      if (!invoice) return null;
      await db
        .from("subscription_invoices")
        .update({ status: "paid", paid_at: now() })
        .eq("id", str(invoice as Row, "id"))
        .throwOnError();
      const row = invoice as Row;
      return {
        id: str(row, "id"),
        schoolId: str(row, "school_id"),
        periodStart: str(row, "period_start"),
        periodEnd: str(row, "period_end"),
        amountXof: num(row, "amount_xof"),
        status: "paid",
        gatewayReference: str(row, "gateway_reference"),
        paidAt: now(),
        createdAt: str(row, "created_at"),
      };
    },

    async setInvoiceGatewayReference(invoiceId, reference) {
      const db = serviceClient();
      await db
        .from("subscription_invoices")
        .update({ gateway_reference: reference })
        .eq("id", invoiceId)
        .neq("status", "paid")
        .throwOnError();
    },

    async appendGatewayEvent(event) {
      const db = serviceClient();
      const { data, error } = await db
        .from("gateway_events")
        .upsert(
          {
            school_id: event.schoolId,
            invoice_id: event.invoiceId,
            provider_event_id: event.providerEventId,
            event_type: event.eventType,
            processed: false,
          },
          { onConflict: "provider_event_id", ignoreDuplicates: true },
        )
        .select("id")
        .maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },

    async setMessagingSettings(schoolId, patch) {
      const db = serviceClient();
      const current = await db
        .from("school_messaging_settings")
        .select("*")
        .eq("school_id", schoolId)
        .maybeSingle();
      const existing = current.data as Row | null;
      await db
        .from("school_messaging_settings")
        .upsert({
          school_id: schoolId,
          auto_enabled: patch.autoEnabled ?? existing?.auto_enabled ?? false,
          send_hour: patch.sendHour ?? (num(existing ?? {}, "send_hour") || 8),
          quiet_hours_start: patch.quietHoursStart ?? (num(existing ?? {}, "quiet_hours_start") || 20),
          quiet_hours_end: patch.quietHoursEnd ?? (num(existing ?? {}, "quiet_hours_end") || 7),
          daily_cap: patch.dailyCap ?? (num(existing ?? {}, "daily_cap") || 20),
          monthly_cap: patch.monthlyCap ?? (num(existing ?? {}, "monthly_cap") || 100),
        })
        .throwOnError();
    },

    async setTemplateApproval(templateId, status) {
      const db = serviceClient();
      await db
        .from("message_templates")
        .update({ approval_status: status })
        .eq("id", templateId)
        .throwOnError();
    },

    async setGlobalSending(enabled) {
      const db = serviceClient();
      await db.from("platform_settings").update({ global_sending_enabled: enabled }).eq("id", true).throwOnError();
    },

    async setGraceDays(days) {
      const db = serviceClient();
      await db.from("platform_settings").update({ grace_days: days }).eq("id", true).throwOnError();
    },

    async setSchoolSubscription(schoolId, status, trialEndsAt) {
      const db = serviceClient();
      await db
        .from("schools")
        .update({ subscription_status: status, trial_ends_at: trialEndsAt })
        .eq("id", schoolId)
        .throwOnError();
    },

    async consumeRateLimit(key, windowStart, max) {
      const db = serviceClient();
      const { data, error } = await db.rpc("consume_rate_limit", {
        p_key: key,
        p_window_start: windowStart,
        p_max: max,
      });
      if (error) throw error;
      return data === true;
    },

    async purgeExpired(input) {
      const db = serviceClient();
      const { error } = await db.rpc("purge_expired_v2_data", {
        p_events_days: input.eventsDays,
        p_consent_months: input.consentsMonths,
      });
      if (error) throw error;
      // La fonction SQL ne renvoie pas de compteur : le journal indique la purge.
      return { messages: 0, events: 0, consents: 0 };
    },

    async appendAudit(entry) {
      await insertAudit(serviceClient(), entry);
    },

    async getAnnualBillingSettings() {
      const db = serviceClient();
      const { data } = await db.from("platform_settings").select("*").single();
      return data ? annualSettingsRow(data as Row) : readAnnualConfig();
    },

    async setAnnualBillingSettings(input) {
      const db = serviceClient();
      const { data: current } = await db.from("platform_settings").select("*").single();
      const before = current ? annualSettingsRow(current as Row) : readAnnualConfig();
      const after = { ...before, ...input.patch };
      await db
        .from("platform_settings")
        .update({
          price_per_student_annual_xof: after.pricePerStudentAnnualXof,
          student_bracket_size: after.studentBracketSize,
          minimum_bracket_students: after.minimumBracketStudents,
          bracket_change_threshold_percent: after.bracketChangeThresholdPercent,
          trial_days: after.trialDays,
          refund_days: after.refundDays,
          grace_days: after.graceDays,
          renewal_notice_days: after.renewalNoticeDays,
        })
        .eq("id", true)
        .throwOnError();
      await insertAudit(db, {
        schoolId: null,
        userId: input.userId,
        action: "billing.platform.update",
        entity: "platform_settings",
        entityId: null,
        details: { before, after },
      });
    },

    async getSchoolBillingOverride(schoolId) {
      const db = serviceClient();
      const { data } = await db
        .from("school_billing_overrides")
        .select("*")
        .eq("school_id", schoolId)
        .maybeSingle();
      return data ? overrideRow(data as Row) : null;
    },

    async setSchoolBillingOverride(input) {
      const db = serviceClient();
      const { data: previous } = await db
        .from("school_billing_overrides")
        .select("*")
        .eq("school_id", input.schoolId)
        .maybeSingle();
      const before = previous ? overrideRow(previous as Row) : null;
      const { data, error } = await db
        .from("school_billing_overrides")
        .upsert(
          {
            school_id: input.schoolId,
            price_per_student_annual_xof: input.pricePerStudentAnnualXof,
            student_bracket_size: input.studentBracketSize,
            minimum_bracket_students: input.minimumBracketStudents,
            reason: input.reason,
            created_by: normalizeAuditUserId(input.userId),
          },
          { onConflict: "school_id" },
        )
        .select("*")
        .maybeSingle();
      if (error) throw error;
      await insertAudit(db, {
        schoolId: input.schoolId,
        userId: input.userId,
        action: "billing.school_override.set",
        entity: "school_billing_override",
        entityId: input.schoolId,
        details: { before, after: data ? overrideRow(data as Row) : null, reason: input.reason },
      });
    },

    async getSubscription(schoolId) {
      const db = serviceClient();
      const { data } = await db
        .from("subscriptions")
        .select("*")
        .eq("school_id", schoolId)
        .maybeSingle();
      return data ? subscriptionRow(data as Row) : null;
    },

    async listSubscriptions() {
      const db = serviceClient();
      const { data } = await db.from("subscriptions").select("*");
      return (data ?? []).map((row) => subscriptionRow(row as Row));
    },

    async upsertSubscription(input) {
      const db = serviceClient();
      const { data, error } = await db
        .from("subscriptions")
        .upsert(
          {
            school_id: input.schoolId,
            academic_year_id: input.academicYearId,
            academic_year_label: input.academicYearLabel,
            status: input.status,
            trial_ends_at: input.trialEndsAt,
            period_start: input.periodStart,
            period_end: input.periodEnd,
            billed_students: input.billedStudents,
            billed_amount_xof: input.billedAmountXof,
            updated_at: now(),
          },
          { onConflict: "school_id" },
        )
        .select("*")
        .single();
      if (error) throw error;
      return subscriptionRow(data as Row);
    },

    async createAnnualInvoice(input) {
      const db = serviceClient();
      const invoiceKind = input.invoiceKind ?? "annual";
      const existing = await db
        .from("subscription_invoices")
        .select("*")
        .eq("school_id", input.schoolId)
        .eq("invoice_kind", invoiceKind)
        .eq("academic_year_label", input.academicYearLabel)
        .eq("is_annual", true)
        .neq("status", "cancelled")
        .maybeSingle();
      if (existing.data) return annualInvoiceRow(existing.data as Row);

      const { data, error } = await db
        .from("subscription_invoices")
        .insert({
          school_id: input.schoolId,
          academic_year_label: input.academicYearLabel,
          period_start: input.periodStart,
          period_end: input.periodEnd,
          amount_xof: input.amountXof,
          billed_students: input.billedStudents,
          unit_price_xof: input.unitPriceXof,
          bracket_size: input.bracketSize,
          prorated: input.prorated,
          invoice_kind: invoiceKind,
          plan_id: input.planId ?? null,
          plan_version: input.planVersion ?? null,
          status: "due",
          is_annual: true,
        })
        .select("*")
        .maybeSingle();
      if (error) {
        if (error.code === "23505") {
          const { data: retry } = await db
            .from("subscription_invoices")
            .select("*")
            .eq("school_id", input.schoolId)
            .eq("invoice_kind", invoiceKind)
            .eq("academic_year_label", input.academicYearLabel)
            .eq("is_annual", true)
            .neq("status", "cancelled")
            .maybeSingle();
          return retry ? annualInvoiceRow(retry as Row) : null;
        }
        throw error;
      }
      return data ? annualInvoiceRow(data as Row) : null;
    },

    async markAnnualInvoicePaid(input) {
      const db = serviceClient();
      const { data: invoice } = await db
        .from("subscription_invoices")
        .select("*")
        .eq("gateway_reference", input.gatewayReference)
        .eq("is_annual", true)
        .neq("status", "cancelled")
        .maybeSingle();
      if (!invoice) return null;
      const row = invoice as Row;
      if (str(row, "status") === "paid") return annualInvoiceRow(row);

      const { data: paid, error } = await db
        .from("subscription_invoices")
        .update({ status: "paid", paid_at: now() })
        .eq("id", str(row, "id"))
        .select("*")
        .maybeSingle();
      if (error) throw error;
      await db
        .from("subscriptions")
        .update({
          status: "active",
          period_start: str(row, "period_start"),
          period_end: str(row, "period_end"),
          updated_at: now(),
        })
        .eq("school_id", str(row, "school_id"))
        .throwOnError();
      return paid ? annualInvoiceRow(paid as Row) : null;
    },

    async requestAnnualRefund(invoiceId, userId) {
      const db = serviceClient();
      const { data } = await db
        .from("subscription_invoices")
        .select("*")
        .eq("id", invoiceId)
        .maybeSingle();
      if (!data) return null;
      const row = data as Row;
      if (!row.refund_requested_at) {
        await db
          .from("subscription_invoices")
          .update({ refund_requested_at: now() })
          .eq("id", invoiceId)
          .throwOnError();
        await insertAudit(db, {
          schoolId: str(row, "school_id"),
          userId,
          action: "billing.refund.requested",
          entity: "subscription_invoice",
          entityId: invoiceId,
          details: {
            amountXof: num(row, "amount_xof"),
            academicYearLabel: str(row, "academic_year_label"),
          },
        });
      }
      const { data: updated } = await db
        .from("subscription_invoices")
        .select("*")
        .eq("id", invoiceId)
        .maybeSingle();
      return updated ? annualInvoiceRow(updated as Row) : null;
    },

    async recordBillingAlert(input) {
      const db = serviceClient();
      const existing = await db
        .from("subscription_alerts")
        .select("id")
        .eq("subscription_id", input.subscriptionId)
        .eq("academic_year_label", input.academicYearLabel)
        .eq("kind", input.kind)
        .maybeSingle();
      if (existing.data) return false;
      const { error } = await db
        .from("subscription_alerts")
        .insert({
          school_id: input.schoolId,
          subscription_id: input.subscriptionId,
          academic_year_label: input.academicYearLabel,
          kind: input.kind,
          billed_students: input.billedStudents,
          actual_students: input.actualStudents,
        })
        .select("id")
        .maybeSingle();
      if (error) {
        if (error.code === "23505") return false;
        throw error;
      }
      return true;
    },

    async countActiveStudents(schoolId) {
      const db = serviceClient();
      const { count, error } = await db
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("school_id", schoolId)
        .eq("status", "active");
      if (error) throw error;
      return count ?? 0;
    },

    async getPricePlan() {
      const db = serviceClient();
      const { data, error } = await db
        .from("price_plans")
        .select("*")
        .eq("code", "licence")
        .order("version", { ascending: false })
        .limit(1);
      if (error || !data || data.length === 0) return defaultPricePlan();
      return pricePlanRow(data[0] as Row);
    },

    async createPricePlanVersion(input) {
      const db = serviceClient();
      const { data: existing } = await db
        .from("price_plans")
        .select("*")
        .eq("code", "licence")
        .order("version", { ascending: false })
        .limit(1);
      const current = existing?.[0] ? pricePlanRow(existing[0] as Row) : defaultPricePlan();
      const { data, error } = await db
        .from("price_plans")
        .insert({
          code: "licence",
          version: current.version + 1,
          licence_xof: input.licenceXof,
          maintenance_xof: input.maintenanceXof,
          maintenance_period_months: input.maintenancePeriodMonths,
          effective_from: new Date().toISOString().slice(0, 10),
        })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Plan tarifaire non créé.");
      await db.from("audit_log").insert({
        user_id: normalizeAuditUserId(input.userId),
        school_id: null,
        action: "price_plan.create",
        entity: "price_plan",
        entity_id: String(data.id),
        details: {
          version: current.version + 1,
          licenceXof: input.licenceXof,
          maintenanceXof: input.maintenanceXof,
        },
        at: new Date().toISOString(),
      });
      return pricePlanRow(data as Row);
    },

    async setLicencePaid(input) {
      const db = serviceClient();
      await db
        .from("schools")
        .update({
          licence_paid_at: input.paidAt,
          maintenance_due_at: input.maintenanceDueAt,
          deletion_marked_at: null,
          subscription_status: "active",
        })
        .eq("id", input.schoolId)
        .throwOnError();
    },

    async setSchoolDeletionMarkedAt(schoolId, date) {
      const db = serviceClient();
      await db
        .from("schools")
        .update({ deletion_marked_at: date })
        .eq("id", schoolId)
        .throwOnError();
    },

    async setSchoolTrialEndsAt(schoolId, date) {
      const db = serviceClient();
      await db
        .from("schools")
        .update({ trial_ends_at: date })
        .eq("id", schoolId)
        .throwOnError();
    },

    async claimEmail(schoolId, type) {
      const db = serviceClient();
      const { error } = await db
        .from("email_log")
        .insert({ school_id: schoolId, type, status: "pending" });
      if (error) {
        if (error.code === "23505") return false;
        throw error;
      }
      return true;
    },

    async markEmailSent(schoolId, type, providerMessageId) {
      const db = serviceClient();
      await db
        .from("email_log")
        .update({
          status: "sent",
          provider_message_id: providerMessageId,
          sent_at: new Date().toISOString(),
        })
        .eq("school_id", schoolId)
        .eq("type", type)
        .throwOnError();
    },

    async releaseEmailClaim(schoolId, type) {
      const db = serviceClient();
      await db
        .from("email_log")
        .delete()
        .eq("school_id", schoolId)
        .eq("type", type)
        .throwOnError();
    },

    async listEmailLog(schoolId) {
      const db = serviceClient();
      const { data, error } = await db
        .from("email_log")
        .select("*")
        .eq("school_id", schoolId)
        .throwOnError();
      if (error) throw error;
      return (data ?? []).map((row) => emailLogRow(row as Row));
    },

    async ensurePaymentReceipt({ schoolId, paymentId, year }) {
      const db = serviceClient();
      const existing = await db
        .from("payment_receipts")
        .select("*")
        .eq("payment_id", paymentId)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) {
        const receipt = receiptRow(existing.data as Row);
        return receipt.schoolId === schoolId ? receipt : null;
      }

      const prefix = `${RECEIPT_NUMBER_PREFIX}-${year}-`;
      const payment = await db
        .from("payments")
        .select("id")
        .eq("id", paymentId)
        .eq("school_id", schoolId)
        .maybeSingle();
      if (payment.error) throw payment.error;
      if (!payment.data) return null;

      const count = await db
        .from("payment_receipts")
        .select("id", { count: "exact", head: true })
        .eq("school_id", schoolId)
        .like("number", `${prefix}%`);
      if (count.error) throw count.error;

      // Deux enregistrements simultanés peuvent viser le même numéro :
      // la contrainte unique tranche, on réessaie avec le numéro suivant.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const sequence = (count.count ?? 0) + 1 + attempt;
        const inserted = await db
          .from("payment_receipts")
          .insert({
            school_id: schoolId,
            payment_id: paymentId,
            token: receiptToken(),
            number: receiptNumber(year, sequence),
          })
          .select("*")
          .maybeSingle();
        if (!inserted.error && inserted.data) return receiptRow(inserted.data as Row);
        if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
        if (inserted.error) {
          // Course entre deux créations : le reçu du paiement existe peut-être déjà.
          const retry = await db
            .from("payment_receipts")
            .select("*")
            .eq("payment_id", paymentId)
            .maybeSingle();
          if (retry.data) return receiptRow(retry.data as Row);
        }
      }
      return null;
    },

    async getPublicReceipt(token) {
      const db = serviceClient();
      const receiptResult = await db
        .from("payment_receipts")
        .select("*")
        .eq("token", token)
        .maybeSingle();
      if (receiptResult.error) throw receiptResult.error;
      if (!receiptResult.data) return null;
      const receipt = receiptRow(receiptResult.data as Row);

      const paymentResult = await db
        .from("payments")
        .select("*")
        .eq("id", receipt.paymentId)
        .maybeSingle();
      if (paymentResult.error) throw paymentResult.error;
      if (!paymentResult.data) return null;
      const payment = paymentResult.data as Row;

      const studentResult = await db
        .from("students")
        .select("*")
        .eq("id", str(payment, "student_id"))
        .maybeSingle();
      if (studentResult.error) throw studentResult.error;
      if (!studentResult.data) return null;
      const student = studentResult.data as Row;

      const schoolResult = await db
        .from("schools")
        .select("*")
        .eq("id", receipt.schoolId)
        .maybeSingle();
      if (schoolResult.error) throw schoolResult.error;
      if (!schoolResult.data) return null;
      const school = schoolResult.data as Row;

      const [classResult, installments, adjustments, payments] = await Promise.all([
        db.from("classes").select("name").eq("id", str(student, "class_id")).maybeSingle(),
        db.from("installments").select("amount_xof, due_date").eq("student_id", str(student, "id")),
        db.from("adjustments").select("amount_xof").eq("student_id", str(student, "id")),
        db.from("payments").select("amount_xof, status").eq("student_id", str(student, "id")),
      ]);

      return {
        receipt,
        school: {
          name: str(school, "name"),
          city: str(school, "city"),
          phone: str(school, "phone"),
          directorName: school.director_name ? String(school.director_name) : null,
        },
        student: {
          firstName: str(student, "first_name"),
          lastName: str(student, "last_name"),
        },
        className: classResult.data ? String((classResult.data as Row).name ?? "") : "",
        payment: {
          amountXof: Number(payment.amount_xof ?? 0),
          paidAt: str(payment, "paid_at").slice(0, 10),
          method: str(payment, "method"),
          reference: payment.reference ? String(payment.reference) : null,
          status: str(payment, "status"),
        },
        balanceInput: {
          installments: (installments.data ?? []).map((row) => ({
            amountXof: Number((row as Row).amount_xof ?? 0),
            dueDate: str(row as Row, "due_date").slice(0, 10),
          })),
          adjustments: (adjustments.data ?? []).map((row) => ({
            amountXof: Number((row as Row).amount_xof ?? 0),
          })),
          payments: (payments.data ?? []).map((row) => ({
            amountXof: Number((row as Row).amount_xof ?? 0),
            status: str(row as Row, "status"),
          })),
        },
      };
    },

    async listPaymentReceipts(schoolId) {
      const db = serviceClient();
      const { data, error } = await db
        .from("payment_receipts")
        .select("*")
        .eq("school_id", schoolId)
        .throwOnError();
      if (error) throw error;
      return (data ?? []).map((row) => receiptRow(row as Row));
    },

    async listParentAccess(schoolId) {
      const db = serviceClient();
      const { data, error } = await db
        .from("parent_access")
        .select("*")
        .eq("school_id", schoolId)
        .throwOnError();
      if (error) throw error;
      return (data ?? []).map((row) => parentAccessRow(row as Row));
    },

    async listParentAccessByPhone(phoneE164) {
      const db = serviceClient();
      const { data, error } = await db
        .from("parent_access")
        .select("*")
        .eq("phone_e164", phoneE164)
        .throwOnError();
      if (error) throw error;
      return (data ?? []).map((row) => parentAccessRow(row as Row));
    },

    async getParentAccessById(accessId) {
      const db = serviceClient();
      const { data, error } = await db
        .from("parent_access")
        .select("*")
        .eq("id", accessId)
        .maybeSingle();
      if (error) throw error;
      return data ? parentAccessRow(data as Row) : null;
    },

    async upsertParentAccessCode(input) {
      const db = serviceClient();
      const guardian = await db
        .from("guardians")
        .select("id")
        .eq("id", input.guardianId)
        .eq("school_id", input.schoolId)
        .maybeSingle();
      if (guardian.error) throw guardian.error;
      if (!guardian.data) return null;

      const inserted = await db
        .from("parent_access")
        .upsert(
          {
            school_id: input.schoolId,
            guardian_id: input.guardianId,
            phone_e164: input.phoneE164,
            code_hash: input.codeHash,
            code_fingerprint: input.codeFingerprint,
            revoked_at: null,
            failed_attempts: 0,
            locked_until: null,
          },
          { onConflict: "school_id,guardian_id" },
        )
        .select("*")
        .maybeSingle();
      if (inserted.error) {
        // 23505 : empreinte déjà attribuée à un autre contact, on retire un code.
        if (inserted.error.code === "23505") return null;
        throw inserted.error;
      }
      return inserted.data ? parentAccessRow(inserted.data as Row) : null;
    },

    async revokeParentAccess(input) {
      const db = serviceClient();
      const { data, error } = await db
        .from("parent_access")
        .update({
          revoked_at: new Date().toISOString(),
          failed_attempts: 0,
          locked_until: null,
        })
        .eq("school_id", input.schoolId)
        .eq("guardian_id", input.guardianId)
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return data ? parentAccessRow(data as Row) : null;
    },

    async updateParentAccessState(input) {
      const db = serviceClient();
      await db
        .from("parent_access")
        .update({
          failed_attempts: input.failedAttempts,
          locked_until: input.lockedUntil,
          last_used_at: input.lastUsedAt,
        })
        .eq("id", input.accessId)
        .throwOnError();
    },

    async getParentPortalData({ schoolId, phoneE164, today }) {
      const db = serviceClient();
      const guardians = await db
        .from("guardians")
        .select("student_id")
        .eq("school_id", schoolId)
        .eq("phone_e164", phoneE164);
      if (guardians.error) throw guardians.error;
      const studentIds = Array.from(
        new Set((guardians.data ?? []).map((row) => String((row as Row).student_id))),
      );
      if (studentIds.length === 0) return null;

      const [school, students, classes, years, installments, adjustments, payments] =
        await Promise.all([
          db.from("schools").select("name, city, phone").eq("id", schoolId).maybeSingle(),
          db
            .from("students")
            .select("id, first_name, last_name, class_id")
            .eq("school_id", schoolId)
            .in("id", studentIds),
          db.from("classes").select("id, name").eq("school_id", schoolId),
          db.from("academic_years").select("label, is_current").eq("school_id", schoolId),
          db
            .from("installments")
            .select("student_id, label, due_date, amount_xof, position")
            .eq("school_id", schoolId)
            .in("student_id", studentIds),
          db
            .from("adjustments")
            .select("student_id, amount_xof")
            .eq("school_id", schoolId)
            .in("student_id", studentIds),
          db
            .from("payments")
            .select("id, student_id, paid_at, amount_xof, method, status, reference")
            .eq("school_id", schoolId)
            .in("student_id", studentIds),
        ]);
      if (school.error) throw school.error;
      if (!school.data) return null;

      const paymentIds = (payments.data ?? []).map((row) => String((row as Row).id));
      const receipts = paymentIds.length
        ? await db
          .from("payment_receipts")
          .select("payment_id, token")
          .in("payment_id", paymentIds)
        : { data: [] as Row[] };
      const currentYear =
        (years.data ?? []).find((row) => (row as Row).is_current === true)
        ?? (years.data ?? []).at(-1);

      return buildParentPortal({
        school: {
          name: str(school.data as Row, "name"),
          city: str(school.data as Row, "city"),
          phone: str(school.data as Row, "phone"),
        },
        students: (students.data ?? []).map((row) => ({
          id: str(row as Row, "id"),
          firstName: str(row as Row, "first_name"),
          lastName: str(row as Row, "last_name"),
          classId: str(row as Row, "class_id"),
        })),
        classes: (classes.data ?? []).map((row) => ({
          id: str(row as Row, "id"),
          name: str(row as Row, "name"),
        })),
        academicYearLabel: currentYear ? str(currentYear as Row, "label") : "",
        installments: (installments.data ?? []).map((row) => ({
          studentId: str(row as Row, "student_id"),
          label: str(row as Row, "label"),
          dueDate: str(row as Row, "due_date").slice(0, 10),
          amountXof: num(row as Row, "amount_xof"),
          position: num(row as Row, "position"),
        })),
        adjustments: (adjustments.data ?? []).map((row) => ({
          studentId: str(row as Row, "student_id"),
          amountXof: num(row as Row, "amount_xof"),
        })),
        payments: (payments.data ?? []).map((row) => ({
          id: str(row as Row, "id"),
          studentId: str(row as Row, "student_id"),
          paidAt: str(row as Row, "paid_at").slice(0, 10),
          amountXof: num(row as Row, "amount_xof"),
          method: str(row as Row, "method"),
          status: str(row as Row, "status"),
          reference: nullableStr(row as Row, "reference"),
        })),
        receipts: (receipts.data ?? []).map((row) => ({
          paymentId: str(row as Row, "payment_id"),
          token: str(row as Row, "token"),
        })),
        today,
      });
    },
  };
}

let cached: V2Repository | null = null;

/** Implémentation V2 Supabase (seule active en production). */
export function getV2Repository(): V2Repository {
  if (!cached) cached = createSupabaseV2Repository();
  return cached;
}
