import type {
  AcademicYear,
  Adjustment,
  AuditEntry,
  FeeItem,
  Guardian,
  Installment,
  Payment,
  PlatformAdmin,
  Profile,
  Reminder,
  School,
  SchoolClass,
  Session,
  Student,
} from "@/lib/types";
import type {
  AnnualBillingSettings,
  AnnualInvoice,
  BillingAlert,
  ConsentEvent,
  EmailLogEntry,
  GatewayEvent,
  InboundMessage,
  MessageEvent,
  MessageTemplate,
  MessagingSettings,
  OutboxMessage,
  PaymentReceipt,
  PlatformSettings,
  PricePlan,
  RateLimitHit,
  SchoolBillingOverride,
  Subscription,
  SubscriptionInvoice,
} from "@/lib/v2/types";
import type { ParentAccess } from "@/lib/parent/types";

/** Shape of the JSON store used by the local repository (tests). */
export interface Database {
  schools: School[];
  profiles: Profile[];
  platformAdmins: PlatformAdmin[];
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  students: Student[];
  guardians: Guardian[];
  feeItems: FeeItem[];
  installments: Installment[];
  adjustments: Adjustment[];
  payments: Payment[];
  reminders: Reminder[];
  auditLog: AuditEntry[];
  session: Session | null;
  /** Champs V2 optionnels : les anciennes sauvegardes restent lisibles. */
  messagingSettings?: MessagingSettings[];
  templates?: MessageTemplate[];
  outbox?: OutboxMessage[];
  messageEvents?: MessageEvent[];
  inboundMessages?: InboundMessage[];
  consentEvents?: ConsentEvent[];
  invoices?: SubscriptionInvoice[];
  gatewayEvents?: GatewayEvent[];
  platformSettings?: PlatformSettings;
  rateLimitHits?: RateLimitHit[];
  /** Champs V2.1 optionnels : une sauvegarde V2 reste lisible sans migration locale. */
  annualBilling?: AnnualBillingSettings;
  billingOverrides?: SchoolBillingOverride[];
  subscriptions?: Subscription[];
  annualInvoices?: AnnualInvoice[];
  billingAlerts?: BillingAlert[];
  pricePlans?: PricePlan[];
  emailLog?: EmailLogEntry[];
  /** Reçus de paiement (V2.3) : optionnel pour rester lisible avec les anciennes sauvegardes. */
  paymentReceipts?: PaymentReceipt[];
  /** Accès parent (espace parent) : optionnel pour les sauvegardes antérieures. */
  parentAccess?: ParentAccess[];
}
