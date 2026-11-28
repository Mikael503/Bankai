import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadDatabase, saveDatabase } from "@/lib/repository/local";
import { createSupabaseRepository } from "@/lib/repository/supabase";
import { isDemoMode } from "@/lib/repository";
import type { Database } from "@/lib/repository/database";
import type { SchoolSnapshot } from "@/lib/types";
import {
  defaultMessagingSettings,
  defaultPlatformSettings,
  type ConsentEvent,
  type GatewayEvent,
  type InboundMessage,
  type MessageEvent,
  type MessageTemplate,
  type MessagingSettings,
  type OutboxMessage,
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
  return db;
}

function now(): string {
  return new Date().toISOString();
}

/** Les événements automatiques n'ont pas de compte Auth ; `system` est traduit en NULL SQL. */
export function normalizeAuditUserId(userId: string): string | null {
  return userId === "system" ? null : userId;
}

/** Magasin local de démonstration : aucune clé requise, aucun réseau. */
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
      };
    },

    async insertOutbox(message) {
      return mutate((db) => {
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
        const invoice = db.invoices!.find((item) => item.id === invoiceId);
        if (invoice) invoice.gatewayReference = reference;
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
  };
}

/** Import différé pour éviter un cycle avec le fabriqueur de repository local. */
async function createLocalRepositorySnapshot(schoolId: string): Promise<SchoolSnapshot> {
  const { createLocalRepository } = await import("@/lib/repository/local");
  return createLocalRepository().getSnapshot(schoolId);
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
const bool = (row: Row, key: string): boolean => row[key] === true;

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
      const [settings, templates, outbox, events, inbound, consents, invoices, gatewayEvents, platform] =
        await Promise.all([
          db.from("school_messaging_settings").select("*").eq("school_id", schoolId).maybeSingle(),
          db.from("message_templates").select("*").eq("school_id", schoolId),
          db.from("outbox_messages").select("*").eq("school_id", schoolId),
          db.from("message_events").select("*").eq("school_id", schoolId),
          db.from("inbound_messages").select("*").eq("school_id", schoolId),
          db.from("consent_events").select("*").eq("school_id", schoolId),
          db.from("subscription_invoices").select("*").eq("school_id", schoolId),
          db.from("gateway_events").select("*").or(`school_id.eq.${schoolId},school_id.is.null`),
          db.from("platform_settings").select("*").single(),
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
              graceDays: num(platform.data as Row, "grace_days") || 7,
            }
          : defaultPlatformSettings(),
      };
    },

    async insertOutbox(message) {
      const db = serviceClient();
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
          period_start: invoice.periodStart,
          period_end: invoice.periodEnd,
          amount_xof: invoice.amountXof,
          status: "due",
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
      const db = serviceClient();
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
    },
  };
}

let cached: V2Repository | null = null;

/** Sélectionne l'implémentation V2 selon le mode démo. */
export function getV2Repository(): V2Repository {
  if (!cached) cached = isDemoMode() ? createLocalV2Repository() : createSupabaseV2Repository();
  return cached;
}
