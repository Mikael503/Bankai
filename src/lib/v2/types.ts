import type { ParentAccess, ParentPortal } from "@/lib/parent/types";
import type { ReminderRuleKey, SchoolSnapshot } from "@/lib/types";

export type V2RuleKey = ReminderRuleKey | "receipt";
export type OutboxStatus =
  | "scheduled"
  | "cancelled"
  | "sending"
  | "sent"
  | "delivered"
  | "read"
  | "failed";
export type ApprovalStatus = "pending" | "approved" | "rejected";
export type ConsentAction = "granted" | "withdrawn";
export type ConsentSource = "form" | "staff" | "inbound";
export type InvoiceStatus = "due" | "paid" | "cancelled";
export type LicenceInvoiceKind = "annual" | "licence" | "maintenance";
export type TrialEmailType =
  | "welcome"
  | "trial_reminder_7"
  | "trial_reminder_1"
  | "trial_ended"
  | "deletion_warning_30"
  | "deletion_warning_7";
export type V2SubscriptionStatus = "trial" | "active" | "past_due" | "suspended";
export type V21SubscriptionStatus =
  | "trial"
  | "active"
  | "to_renew"
  | "past_due"
  | "suspended";

export interface AnnualBillingSettings {
  pricePerStudentAnnualXof: number;
  studentBracketSize: number;
  minimumBracketStudents: number;
  bracketChangeThresholdPercent: number;
  trialDays: number;
  refundDays: number;
  graceDays: number;
  renewalNoticeDays: number;
}

export interface SchoolBillingOverride {
  schoolId: string;
  pricePerStudentAnnualXof: number | null;
  studentBracketSize: number | null;
  minimumBracketStudents: number | null;
  reason: string;
  createdBy: string | null;
  createdAt: string;
}

export interface AnnualInvoice extends SubscriptionInvoice {
  academicYearLabel: string;
  billedStudents: number;
  unitPriceXof: number;
  bracketSize: number;
  prorated: boolean;
  refundRequestedAt: string | null;
  refundedAt: string | null;
  /** Type de facture : historique par effectif, licence unique ou maintenance. */
  invoiceKind?: LicenceInvoiceKind;
  planId?: string | null;
  planVersion?: number | null;
}

export interface PricePlan {
  id: string;
  code: string;
  version: number;
  licenceXof: number;
  maintenanceXof: number;
  maintenancePeriodMonths: number;
  effectiveFrom: string;
  retiredAt: string | null;
}

export interface EmailLogEntry {
  id: string;
  schoolId: string;
  type: TrialEmailType;
  status: "pending" | "sent" | "failed";
  providerMessageId: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface BillingAlert {
  id: string;
  schoolId: string;
  subscriptionId: string;
  academicYearLabel: string;
  kind: "bracket_exceeded";
  billedStudents: number;
  actualStudents: number;
  createdAt: string;
}

export interface MessagingSettings {
  schoolId: string;
  autoEnabled: boolean;
  sendHour: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  dailyCap: number;
  monthlyCap: number;
}

export interface MessageTemplate {
  id: string;
  schoolId: string;
  ruleKey: V2RuleKey;
  providerTemplateName: string;
  language: string;
  variables: string[];
  approvalStatus: ApprovalStatus;
  createdAt: string;
}

export interface OutboxMessage {
  id: string;
  schoolId: string;
  studentId: string;
  guardianId: string;
  installmentId: string | null;
  ruleKey: V2RuleKey;
  idempotencyKey: string;
  scheduledFor: string;
  status: OutboxStatus;
  providerMessageId: string | null;
  attempts: number;
  lastErrorCode: string | null;
  costEstimateXof: number;
  messageText: string;
  phoneE164: string;
  createdAt: string;
}

export interface OutboxCandidate {
  schoolId: string;
  studentId: string;
  guardianId: string;
  installmentId: string | null;
  ruleKey: V2RuleKey;
  idempotencyKey: string;
  messageText: string;
  phoneE164: string;
  costEstimateXof: number;
  scheduledFor: string;
}

export interface MessageEvent {
  id: string;
  schoolId: string;
  outboxMessageId: string;
  providerEventId: string;
  eventType: "sent" | "delivered" | "read" | "failed";
  errorCode: string | null;
  receivedAt: string;
}

export interface InboundMessage {
  id: string;
  schoolId: string;
  guardianId: string;
  providerEventId: string;
  body: string;
  isOptOut: boolean;
  receivedAt: string;
}

export interface ConsentEvent {
  id: string;
  schoolId: string;
  guardianId: string;
  action: ConsentAction;
  source: ConsentSource;
  recordedBy: string;
  createdAt: string;
}

export interface SubscriptionInvoice {
  id: string;
  schoolId: string;
  periodStart: string;
  periodEnd: string;
  amountXof: number;
  status: InvoiceStatus;
  gatewayReference: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface GatewayEvent {
  id: string;
  schoolId: string | null;
  invoiceId: string | null;
  providerEventId: string;
  eventType: string;
  processed: boolean;
  receivedAt: string;
}

export interface PlatformSettings {
  globalSendingEnabled: boolean;
  messageRateXof: number;
  graceDays?: number;
}

export interface RateLimitHit {
  key: string;
  windowStart: number;
  count: number;
}

/** Reçu d'un paiement de frais scolaires, accessible par lien public. */
export interface PaymentReceipt {
  id: string;
  schoolId: string;
  paymentId: string;
  token: string;
  number: string;
  createdAt: string;
}

/** Données minimales exposées sur la page publique d'un reçu. */
export interface PublicReceipt {
  receipt: PaymentReceipt;
  school: {
    name: string;
    city: string;
    phone: string;
    directorName: string | null;
  };
  student: {
    firstName: string;
    lastName: string;
  };
  className: string;
  payment: {
    amountXof: number;
    paidAt: string;
    method: string;
    reference: string | null;
    status: string;
  };
  balanceInput: {
    installments: Array<{ amountXof: number; dueDate: string }>;
    adjustments: Array<{ amountXof: number }>;
    payments: Array<{ amountXof: number; status: string }>;
  };
}

export interface V2Snapshot extends SchoolSnapshot {
  messagingSettings: MessagingSettings;
  templates: MessageTemplate[];
  outbox: OutboxMessage[];
  messageEvents: MessageEvent[];
  inboundMessages: InboundMessage[];
  consentEvents: ConsentEvent[];
  invoices: SubscriptionInvoice[];
  gatewayEvents: GatewayEvent[];
  platformSettings: PlatformSettings;
  /** Champs V2.1 optionnels pour ne pas casser les snapshots de test V2. */
  subscription?: Subscription | null;
  annualInvoices?: AnnualInvoice[];
  billingAlerts?: BillingAlert[];
  annualSettings?: AnnualBillingSettings;
  /** Champs licence : plan tarifaire courant et journal des e-mails d'essai. */
  pricePlan?: PricePlan | null;
  emailLog?: EmailLogEntry[];
}

export interface V2Config {
  productionSending: boolean;
  allowedTestNumbers: string[];
  whatsappAdapter: "mock" | "http" | "meta";
  whatsappApiUrl: string;
  whatsappApiToken: string;
  whatsappPhoneNumberId: string;
  whatsappTemplateLanguage: string;
  paymentGateway: "mock" | "http" | "fedapay";
  paymentApiUrl: string;
  paymentApiKey: string;
  messageRateXof: number;
  subscriptionPriceXof: number;
  monthlyCap: number;
  dailyCap: number;
  graceDays: number;
  retentionEventsDays: number;
  retentionConsentMonths: number;
  rateLimitWindowSeconds: number;
  rateLimitMaxRequests: number;
  cronSecret: string;
  whatsappWebhookSecret: string;
  whatsappWebhookVerifyToken: string;
  paymentWebhookSecret: string;
}

export interface V2Repository {
  listSchoolIds(): Promise<string[]>;
  getV2Snapshot(schoolId: string): Promise<V2Snapshot>;
  insertOutbox(message: OutboxCandidate): Promise<boolean>;
  updateOutbox(key: string, patch: Partial<OutboxMessage>): Promise<void>;
  appendMessageEvent(
    event: Omit<MessageEvent, "id" | "receivedAt">,
  ): Promise<boolean>;
  appendInboundMessage(
    message: Omit<InboundMessage, "id" | "receivedAt">,
  ): Promise<InboundMessage>;
  recordConsent(event: Omit<ConsentEvent, "id" | "createdAt">): Promise<void>;
  updateGuardianConsent(
    guardianId: string,
    consent: boolean,
    date: string | null,
  ): Promise<void>;
  createInvoice(
    invoice: Omit<
      SubscriptionInvoice,
      "id" | "createdAt" | "status" | "paidAt" | "gatewayReference"
    >,
  ): Promise<SubscriptionInvoice>;
  markInvoicePaid(input: {
    providerEventId: string;
    gatewayReference: string;
  }): Promise<SubscriptionInvoice | null>;
  setInvoiceGatewayReference(invoiceId: string, reference: string): Promise<void>;
  appendGatewayEvent(
    event: Omit<GatewayEvent, "id" | "receivedAt" | "processed">,
  ): Promise<boolean>;
  setMessagingSettings(
    schoolId: string,
    patch: Partial<MessagingSettings>,
  ): Promise<void>;
  setTemplateApproval(templateId: string, status: ApprovalStatus): Promise<void>;
  setGlobalSending(enabled: boolean): Promise<void>;
  setGraceDays(days: number): Promise<void>;
  setSchoolSubscription(
    schoolId: string,
    status: V2SubscriptionStatus,
    trialEndsAt: string | null,
  ): Promise<void>;
  consumeRateLimit(key: string, windowStart: number, max: number): Promise<boolean>;
  purgeExpired(input: {
    eventsDays: number;
    consentsMonths: number;
    now: Date;
  }): Promise<{ messages: number; events: number; consents: number }>;
  appendAudit(entry: {
    schoolId: string | null;
    userId: string;
    action: string;
    entity: string;
    entityId: string | null;
    details: Record<string, unknown>;
  }): Promise<void>;
  getAnnualBillingSettings(): Promise<AnnualBillingSettings>;
  setAnnualBillingSettings(input: {
    patch: Partial<AnnualBillingSettings>;
    userId: string;
  }): Promise<void>;
  getSchoolBillingOverride(schoolId: string): Promise<SchoolBillingOverride | null>;
  setSchoolBillingOverride(input: {
    schoolId: string;
    pricePerStudentAnnualXof: number | null;
    studentBracketSize: number | null;
    minimumBracketStudents: number | null;
    reason: string;
    userId: string;
  }): Promise<void>;
  getSubscription(schoolId: string): Promise<Subscription | null>;
  listSubscriptions(): Promise<Subscription[]>;
  upsertSubscription(
    input: Omit<Subscription, "id" | "createdAt" | "updatedAt">,
  ): Promise<Subscription>;
  createAnnualInvoice(
    input: Omit<
      AnnualInvoice,
      | "id"
      | "createdAt"
      | "status"
      | "paidAt"
      | "gatewayReference"
      | "refundRequestedAt"
      | "refundedAt"
    >,
  ): Promise<AnnualInvoice | null>;
  markAnnualInvoicePaid(input: {
    providerEventId: string;
    gatewayReference: string;
  }): Promise<AnnualInvoice | null>;
  requestAnnualRefund(invoiceId: string, userId: string): Promise<AnnualInvoice | null>;
  recordBillingAlert(input: Omit<BillingAlert, "id" | "createdAt">): Promise<boolean>;
  countActiveStudents(schoolId: string): Promise<number>;
  /** Plan tarifaire courant (licence + maintenance). */
  getPricePlan(): Promise<PricePlan>;
  createPricePlanVersion(input: {
    licenceXof: number;
    maintenanceXof: number;
    maintenancePeriodMonths: number;
    userId: string;
  }): Promise<PricePlan>;
  /** Marque la licence payée, fixe l'échéance de maintenance et annule le marquage. */
  setLicencePaid(input: {
    schoolId: string;
    paidAt: string;
    maintenanceDueAt: string;
  }): Promise<void>;
  setSchoolDeletionMarkedAt(schoolId: string, date: string | null): Promise<void>;
  setSchoolTrialEndsAt(schoolId: string, date: string | null): Promise<void>;
  /** Réserve l'envoi d'un e-mail (unique école + type) ; faux s'il existe déjà. */
  claimEmail(schoolId: string, type: TrialEmailType): Promise<boolean>;
  markEmailSent(
    schoolId: string,
    type: TrialEmailType,
    providerMessageId: string,
  ): Promise<void>;
  releaseEmailClaim(schoolId: string, type: TrialEmailType): Promise<void>;
  listEmailLog(schoolId: string): Promise<EmailLogEntry[]>;
  /** Crée (ou retrouve) le reçu d'un paiement ; la numérotation est propre à l'école. */
  ensurePaymentReceipt(input: {
    schoolId: string;
    paymentId: string;
    year: number;
  }): Promise<PaymentReceipt | null>;
  /** Reçu public par jeton, sans session : renvoie null si le jeton est inconnu. */
  getPublicReceipt(token: string): Promise<PublicReceipt | null>;
  listPaymentReceipts(schoolId: string): Promise<PaymentReceipt[]>;
  /** Espace parent : état des accès d'une école et résolution par numéro. */
  listParentAccess(schoolId: string): Promise<ParentAccess[]>;
  listParentAccessByPhone(phoneE164: string): Promise<ParentAccess[]>;
  getParentAccessById(accessId: string): Promise<ParentAccess | null>;
  /** Crée ou remplace le code d'un contact ; null si l'empreinte est déjà prise. */
  upsertParentAccessCode(input: {
    schoolId: string;
    guardianId: string;
    phoneE164: string;
    codeHash: string;
    codeFingerprint: string;
  }): Promise<ParentAccess | null>;
  revokeParentAccess(input: {
    schoolId: string;
    guardianId: string;
  }): Promise<ParentAccess | null>;
  updateParentAccessState(input: {
    accessId: string;
    failedAttempts: number;
    lockedUntil: string | null;
    lastUsedAt: string | null;
  }): Promise<void>;
  /** Données strictement limitées aux élèves du numéro, dans cette école. */
  getParentPortalData(input: {
    schoolId: string;
    phoneE164: string;
    today: string;
  }): Promise<ParentPortal | null>;
}

export interface Subscription {
  id: string;
  schoolId: string;
  academicYearId: string | null;
  academicYearLabel: string;
  status: V21SubscriptionStatus;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  billedStudents: number;
  billedAmountXof: number;
  createdAt: string;
  updatedAt: string;
}

export function defaultPlatformSettings(): PlatformSettings {
  return { globalSendingEnabled: false, messageRateXof: 0, graceDays: 7 };
}

export function defaultMessagingSettings(schoolId: string): MessagingSettings {
  return {
    schoolId,
    autoEnabled: false,
    sendHour: 8,
    quietHoursStart: 20,
    quietHoursEnd: 7,
    dailyCap: 20,
    monthlyCap: 100,
  };
}
