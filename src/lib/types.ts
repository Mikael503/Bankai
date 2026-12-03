export type ID = string;
export type Role = "director" | "secretary";
export type SubscriptionStatus = "trial" | "active" | "past_due" | "suspended";
export type StudentStatus = "active" | "left";
export type PaymentMethod = "cash" | "mobile_money" | "other";
export type PaymentStatus = "valid" | "reversed";
export type TemplateKey = "before_due" | "due_day" | "late" | "receipt";
export type ReminderRuleKey = "before_due" | "due_day" | "late";

export interface ReminderRules {
  daysBefore: number;
  dueDay: boolean;
  repeatEveryDays: number;
  maxLateReminders: number;
}

export interface SchoolSettings {
  reminderRules: ReminderRules;
  templates: Record<TemplateKey, string>;
}

export interface School {
  id: ID;
  name: string;
  phone: string;
  city: string;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  settings: SchoolSettings;
  createdAt: string;
  isDemo?: boolean;
  /** Effectif fictif d'une école de démonstration, sans créer des centaines d'élèves. */
  demoStudentCount?: number;
  /** Champs de l'inscription libre et de la licence (optionnels pour les anciennes données). */
  whatsappPhoneE164?: string | null;
  directorName?: string | null;
  licencePaidAt?: string | null;
  maintenanceDueAt?: string | null;
  deletionMarkedAt?: string | null;
}

export interface Profile {
  id: ID;
  schoolId: ID;
  fullName: string;
  email: string;
  role: Role;
}

export interface AcademicYear {
  id: ID;
  schoolId: ID;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface SchoolClass {
  id: ID;
  schoolId: ID;
  academicYearId: ID;
  name: string;
}

export interface Student {
  id: ID;
  schoolId: ID;
  firstName: string;
  lastName: string;
  classId: ID;
  status: StudentStatus;
  createdAt: string;
}

export interface Guardian {
  id: ID;
  schoolId: ID;
  studentId: ID;
  fullName: string;
  phoneRaw: string;
  phoneE164: string | null;
  isPrimary: boolean;
  whatsappConsent: boolean;
  consentDate: string | null;
}

export interface FeeItem {
  id: ID;
  schoolId: ID;
  classId: ID;
  label: string;
  amountXof: number;
}

export interface Installment {
  id: ID;
  schoolId: ID;
  studentId: ID;
  label: string;
  dueDate: string;
  amountXof: number;
  position: number;
}

export interface Adjustment {
  id: ID;
  schoolId: ID;
  studentId: ID;
  amountXof: number;
  reason: string;
  createdAt: string;
}

export interface Payment {
  id: ID;
  schoolId: ID;
  studentId: ID;
  paidAt: string;
  amountXof: number;
  method: PaymentMethod;
  reference: string | null;
  recordedBy: ID;
  status: PaymentStatus;
  reversedOf: ID | null;
  reversalReason: string | null;
  createdAt: string;
}

export interface Reminder {
  id: ID;
  schoolId: ID;
  studentId: ID;
  installmentId: ID;
  ruleKey: ReminderRuleKey;
  messageText: string;
  openedAt: string | null;
  confirmedSentAt: string | null;
  createdBy: ID;
  createdAt: string;
}

export interface AuditEntry {
  id: ID;
  schoolId: ID | null;
  userId: ID | null;
  action: string;
  entity: string;
  entityId: ID | null;
  details: Record<string, unknown>;
  at: string;
}

export interface PlatformAdmin {
  userId: ID;
  email: string;
}

export interface SchoolSnapshot {
  school: School;
  profiles: Profile[];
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
}

export interface AdminSnapshot {
  schools: School[];
  profiles: Profile[];
  platformAdmins: PlatformAdmin[];
}

export interface Session {
  userId: ID;
  email: string;
  fullName: string;
  role: Role | "platform_admin";
  schoolId: ID | null;
  isDemo: boolean;
}

export interface ImportRow {
  line: number;
  lastName: string;
  firstName: string;
  className: string;
  guardianName: string;
  guardianPhone: string;
  error?: string;
  duplicateOf?: number;
}

export interface GuardianInput {
  fullName: string;
  phoneRaw: string;
  whatsappConsent: boolean;
  consentDate: string | null;
  isPrimary?: boolean;
}

export type DomainAction =
  | { type: "createAcademicYear"; input: { label: string; startDate: string; endDate: string; isCurrent: boolean } }
  | { type: "setCurrentAcademicYear"; academicYearId: ID }
  | { type: "createClass"; input: { academicYearId: ID; name: string } }
  | { type: "setFeeItem"; input: { classId: ID; label: string; amountXof: number } }
  | {
      type: "createStudent";
      input: {
        firstName: string;
        lastName: string;
        classId: ID;
        guardians: GuardianInput[];
      };
    }
  | {
      type: "updateStudent";
      studentId: ID;
      input: { firstName: string; lastName: string; classId: ID; guardians: GuardianInput[] };
    }
  | { type: "archiveStudent"; studentId: ID }
  | { type: "importStudents"; rows: ImportRow[]; className: string }
  | { type: "generateInstallments"; input: { classId: ID; count: number; firstDueDate: string; intervalDays: number; label: string } }
  | { type: "createAdjustment"; input: { studentId: ID; amountXof: number; reason: string } }
  | {
      type: "recordPayment";
      input: { studentId: ID; paidAt: string; amountXof: number; method: PaymentMethod; reference: string | null };
    }
  | { type: "reversePayment"; paymentId: ID; reason: string }
  | {
      type: "createReminder";
      input: { studentId: ID; installmentId: ID; ruleKey: ReminderRuleKey; messageText: string };
    }
  | { type: "confirmReminderSent"; reminderId: ID }
  | { type: "updateSchoolSettings"; input: SchoolSettings }
  | { type: "createStaff"; input: { fullName: string; email: string; role: Role } };

export type GlobalAction =
  | {
      type: "createSchool";
      input: {
        name: string;
        phone: string;
        city: string;
        directorName: string;
        directorEmail: string;
        subscriptionStatus: SubscriptionStatus;
        trialEndsAt: string | null;
      };
    }
  | {
      type: "setSchoolSubscription";
      schoolId: ID;
      subscriptionStatus: SubscriptionStatus;
      trialEndsAt: string | null;
    }
  | { type: "setPlatformAdmin"; userId: ID; email: string };

export interface AppRepository {
  isDemo(): boolean;
  getSession(): Promise<Session | null>;
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  getAdminSnapshot(): Promise<AdminSnapshot>;
  getSnapshot(schoolId: ID): Promise<SchoolSnapshot>;
  apply(schoolId: ID, userId: ID, action: DomainAction): Promise<void>;
  applyGlobal(userId: ID, action: GlobalAction): Promise<void>;
}
