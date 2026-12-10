import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalV2Repository } from "@/lib/v2/repository";

const directory = mkdtempSync(join(tmpdir(), "recus-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

// Configuration par défaut sans données de démo
const seed = {
  schools: [{ id: "rct-school-1" }],
  payments: [
    { id: "pay-1", schoolId: "rct-school-1", studentId: "stud-1", amountXof: 5000, reference: null },
    { id: "pay-2", schoolId: "rct-school-1", studentId: "stud-2", amountXof: 3000, reference: null },
  ],
  students: [
    { id: "stud-1", firstName: "Marie", lastName: "Dupont", classId: "cls-1" },
    { id: "stud-2", firstName: "Paul", lastName: "Martin", classId: "cls-1" },
  ],
};

beforeAll(() => {
  writeFileSync(store, JSON.stringify(seed), "utf8");
});

describe("dépôt local des reçus", () => {
  it("crée un reçu une seule fois par paiement et numérote par école", async () => {
    const repository = createLocalV2Repository();
    const schoolId = seed.schools[0].id;
    const [first] = seed.payments.filter((item) => item.schoolId === schoolId);

    const created = await repository.ensurePaymentReceipt({
      schoolId,
      paymentId: first.id,
      year: 2026,
    });
    expect(created).not.toBeNull();
    expect(created!.number).toBe("REC-2026-00001");
    expect(created!.token.length).toBeGreaterThanOrEqual(16);

    const again = await repository.ensurePaymentReceipt({
      schoolId,
      paymentId: first.id,
      year: 2026,
    });
    expect(again).not.toBeNull();
    expect(again!.id).toBe(created!.id); // Déjà créé : même reçu, pas de doublon
  });

  it("liste les reçus d'une école", async () => {
    const repository = createLocalV2Repository();
    const schoolId = seed.schools[0].id;
    for (const payment of seed.payments) {
      await repository.ensurePaymentReceipt({ schoolId, paymentId: payment.id, year: 2026 });
    }
    const receipts = await repository.listPaymentReceipts(schoolId);
    expect(receipts).toHaveLength(2);
  });

  it("retourne null pour un jeton inconnu", async () => {
    const repository = createLocalV2Repository();
    const receipt = await repository.getPublicReceipt("token-inexistant");
    expect(receipt).toBeNull();
  });
});