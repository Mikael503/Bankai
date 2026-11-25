import type { DomainAction, Session } from "@/lib/types";

const DIRECTOR_ONLY: ReadonlySet<DomainAction["type"]> = new Set([
  "createAcademicYear",
  "setCurrentAcademicYear",
  "createClass",
  "setFeeItem",
  "generateInstallments",
  "updateSchoolSettings",
  "createStaff",
]);

export function canAccessSchool(session: Session | null, schoolId: string): boolean {
  if (!session) return false;
  if (session.role === "platform_admin") return true;
  return session.schoolId === schoolId;
}

export function canPerformAction(session: Session | null, actionType: DomainAction["type"]): boolean {
  if (!session) return false;
  if (session.role === "platform_admin") return true;
  if (session.role === "director") return true;
  return !DIRECTOR_ONLY.has(actionType);
}
