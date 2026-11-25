import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { canAccessSchool, canPerformAction } from "@/lib/domain/access";
import type { Session } from "@/lib/types";

const director: Session = { userId: "u1", email: "d@demo.local", fullName: "Directeur", role: "director", schoolId: "s1", isDemo: false };
const secretary: Session = { ...director, userId: "u2", role: "secretary" };
const admin: Session = { ...director, userId: "u3", role: "platform_admin", schoolId: null };
const other: Session = { ...director, userId: "u4", schoolId: "s2" };

describe("isolation des écoles", () => {
  it("chaque utilisateur ne voit que son école", () => {
    expect(canAccessSchool(director, "s1")).toBe(true);
    expect(canAccessSchool(director, "s2")).toBe(false);
    expect(canAccessSchool(other, "s1")).toBe(false);
    expect(canAccessSchool(admin, "s1")).toBe(true);
    expect(canAccessSchool(null, "s1")).toBe(false);
  });

  it("le secrétariat ne modifie ni barème ni réglages", () => {
    expect(canPerformAction(secretary, "recordPayment")).toBe(true);
    expect(canPerformAction(secretary, "createReminder")).toBe(true);
    expect(canPerformAction(secretary, "setFeeItem")).toBe(false);
    expect(canPerformAction(secretary, "updateSchoolSettings")).toBe(false);
    expect(canPerformAction(director, "updateSchoolSettings")).toBe(true);
  });

  it("les politiques SQL filent toutes les tables par school_id", () => {
    const rls = readFileSync(resolve("./supabase/migrations/0002_rls.sql"), "utf8");
    for (const table of [
      "schools", "profiles", "academic_years", "classes", "students", "guardians",
      "fee_items", "installments", "adjustments", "payments", "reminders", "audit_log",
    ]) {
      expect(rls).toContain(`alter table ${table} enable row level security;`);
      expect(rls).toContain(`on ${table} for`);
    }
    expect(rls).toContain("current_school_id()");
    expect(rls).toContain("public.is_platform_admin()");
  });
});
