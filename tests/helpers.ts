import { DEFAULT_SCHOOL_SETTINGS } from "@/lib/domain/messages";
import type { SchoolSnapshot } from "@/lib/types";

export const TODAY = new Date("2026-11-25T12:00:00.000Z");

export function makeSnapshot(overrides: Partial<SchoolSnapshot> = {}): SchoolSnapshot {
  const base: SchoolSnapshot = {
    school: {
      id: "school-1",
      name: "École Espoir",
      phone: "",
      city: "Cotonou",
      subscriptionStatus: "active",
      trialEndsAt: null,
      settings: DEFAULT_SCHOOL_SETTINGS,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    profiles: [],
    academicYears: [],
    classes: [{ id: "class-1", schoolId: "school-1", academicYearId: "year-1", name: "6e" }],
    students: [{ id: "student-1", schoolId: "school-1", firstName: "Awa", lastName: "Dossou", classId: "class-1", status: "active", createdAt: "2026-01-01T00:00:00.000Z" }],
    guardians: [{
      id: "guardian-1",
      schoolId: "school-1",
      studentId: "student-1",
      fullName: "Mme Dossou",
      phoneRaw: "01 96 12 34 56",
      phoneE164: "+2290196123456",
      isPrimary: true,
      whatsappConsent: true,
      consentDate: "2026-01-01",
    }],
    feeItems: [],
    installments: [{ id: "i-late", schoolId: "school-1", studentId: "student-1", label: "Tranche 1", dueDate: "2026-11-18", amountXof: 40000, position: 1 }],
    adjustments: [],
    payments: [],
    reminders: [],
    auditLog: [],
  };
  return { ...base, ...overrides };
}
