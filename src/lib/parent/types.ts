/** Types de l'espace parent, partagés par les deux dépôts et l'interface. */
import type { BalanceStatus } from "@/lib/domain/balance";

/** Ligne `parent_access` : le code n'existe qu'en hachage côté base. */
export interface ParentAccess {
  id: string;
  schoolId: string;
  guardianId: string;
  phoneE164: string;
  codeHash: string;
  codeFingerprint: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
}

export interface ParentPortalPayment {
  id: string;
  paidAt: string;
  amountXof: number;
  method: string;
  status: string;
  reference: string | null;
  /** Jeton du reçu existant ; null si le reçu n'a pas encore été émis. */
  receiptToken: string | null;
}

export interface ParentPortalChild {
  studentId: string;
  firstName: string;
  lastName: string;
  className: string;
  academicYearLabel: string;
  totalDueXof: number;
  paidTotalXof: number;
  balanceXof: number;
  overdueXof: number;
  status: BalanceStatus;
  nextDue: { label: string; dueDate: string; amountXof: number } | null;
  payments: ParentPortalPayment[];
}

export interface ParentPortal {
  school: { name: string; city: string; phone: string };
  children: ParentPortalChild[];
}
