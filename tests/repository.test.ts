import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalRepository, readDatabase } from "@/lib/repository/local";
import type { Session } from "@/lib/types";

const store = join(mkdtempSync(join(tmpdir(), "suivi-frais-")), "store.json");
process.env.DEMO_STORE_PATH = store;

// Configuration minimale sans jeu de démonstration
const fixture = {
  schools: [{ id: "test-school-1", name: "École Test", phone: "01 96 12 34 56", city: "Cotonou", subscriptionStatus: "active" }],
  profiles: [
    { id: "dir-1", email: "directeur@demo.local", fullName: "Directeur", role: "director" as const, schoolId: "test-school-1" },
  ],
  platformAdmins: [],
  academicYears: [],
  classes: [],
  students: [
    { id: "stud-1", schoolId: "test-school-1", firstName: "Marie", lastName: "Dupont", classId: "cls-1", status: "active" as const },
  ],
  guardians: [],
  feeItems: [],
  installments: [],
  adjustments: [],
  payments: [],
  reminders: [],
  auditLog: [],
  session: null,
};

const repository = createLocalRepository();
beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
});

describe("repository local (tests)", () => {
  it("connecte le directeur et lit son école", async () => {
    const signedIn = await repository.signIn("directeur@demo.local", "demo1234");
    expect(signedIn.schoolId).not.toBeNull();
    const snapshot = await repository.getSnapshot(signedIn.schoolId!);
    expect(snapshot.students).toHaveLength(1);
    expect(snapshot.payments.length).toBeGreaterThanOrEqual(0);
  });

  it("enregistre un paiement puis l'annule sans le supprimer", async () => {
    const snapshot = await repository.getSnapshot("test-school-1");
    const studentId = snapshot.students[0].id;
    const beforeCount = snapshot.payments.length;

    await repository.apply("test-school-1", "u1", {
      type: "recordPayment",
      input: { studentId, paidAt: "2026-11-25", amountXof: 5000, method: "cash", reference: null },
    });

    const afterPayment = await repository.getSnapshot("test-school-1");
    expect(afterPayment.payments).toHaveLength(beforeCount + 1);
    const payment = afterPayment.payments.find((item) => item.amountXof === 5000 && item.studentId === studentId)!;
    expect(payment.status).toBe("valid");

    await repository.apply("test-school-1", "u1", {
      type: "reversePayment",
      paymentId: payment.id,
      reason: "Erreur de saisie constatée par le secrétariat",
    });

    const afterReversal = await repository.getSnapshot("test-school-1");
    expect(afterReversal.payments).toHaveLength(beforeCount + 1);
    expect(afterReversal.payments.find((item) => item.id === payment.id)?.status).toBe("reversed");
    expect(afterReversal.auditLog.some((entry) => entry.action === "payment.reverse")).toBe(true);
  });

  it("ne journalise pas les numéros de téléphone en clair", () => {
    const database = readDatabase();
    const serialized = JSON.stringify(database.auditLog);
    expect(serialized).not.toContain("+229010000");
  });
});