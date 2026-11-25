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

/** Shape of the JSON store used by the local demo repository. */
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
}
