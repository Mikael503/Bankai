import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalRepository, readDatabase } from "@/lib/repository/local";
import type { Session } from "@/lib/types";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const repository = createLocalRepository();
const fixture = JSON.parse(readFileSync("src/demo/demo-seed.json", "utf8").replace(/^\uFEFF/, "")) as {
  schools: Array<{ id: string }>;
  profiles: Array<{ id: string; email: string; role: "director" | "secretary"; fullName: string }>;
};
const session: Session = {
  userId: fixture.profiles[0].id,
  email: fixture.profiles[0].email,
  fullName: fixture.profiles[0].fullName,
  role: fixture.profiles[0].role,
  schoolId: fixture.schools[0].id,
  isDemo: true,
};

beforeAll(() => {
  const fixture = readFileSync("src/demo/demo-seed.json", "utf8").replace(/^\uFEFF/, "");
  writeFileSync(store, fixture, "utf8");
});

describe("repository local (démo)", () => {
  it("connecte le directeur et lit son école", async () => {
    const signedIn = await repository.signIn("directeur@demo.local", "demo1234");
    expect(signedIn.schoolId).toBe(session.schoolId);
    const snapshot = await repository.getSnapshot(signedIn.schoolId!);
    expect(snapshot.students).toHaveLength(40);
    expect(snapshot.payments.length).toBeGreaterThan(0);
  });

  it("enregistre un paiement puis l'annule sans le supprimer", async () => {
    const snapshot = await repository.getSnapshot(session.schoolId!);
    const studentId = snapshot.students[0].id;
    const beforeCount = snapshot.payments.length;

    await repository.apply(session.schoolId!, session.userId, {
      type: "recordPayment",
      input: { studentId, paidAt: "2026-11-25", amountXof: 5000, method: "cash", reference: null },
    });

    const afterPayment = await repository.getSnapshot(session.schoolId!);
    expect(afterPayment.payments).toHaveLength(beforeCount + 1);
    const payment = afterPayment.payments.find((item) => item.amountXof === 5000 && item.studentId === studentId)!;
    expect(payment.status).toBe("valid");

    await repository.apply(session.schoolId!, session.userId, {
      type: "reversePayment",
      paymentId: payment.id,
      reason: "Erreur de saisie constatée par le secrétariat",
    });

    const afterReversal = await repository.getSnapshot(session.schoolId!);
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
