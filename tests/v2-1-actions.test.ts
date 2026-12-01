import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Session } from "@/lib/types";
import type { V2Repository } from "@/lib/v2/types";

const shared = vi.hoisted(() => ({
  session: { current: null as Session | null },
  repository: { current: null as V2Repository | null },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repository")>("@/lib/repository");
  return {
    ...actual,
    getRepository: () => ({ getSession: async () => shared.session.current }),
  };
});
vi.mock("@/lib/v2/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/v2/repository")>("@/lib/v2/repository");
  return {
    ...actual,
    getV2Repository: () => shared.repository.current,
  };
});

const { createLocalV2Repository } = await import("@/lib/v2/repository");
const { submitV2Action } = await import("@/lib/server/v2-actions");

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-actions-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const fixture = readFileSync("src/demo/demo-seed.json", "utf8").replace(/^\uFEFF/, "");
const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";
const adminId = "22222222-2222-4222-8222-222222222222";
const directorId = "11111111-1111-4111-8111-111111111111";
const repository = createLocalV2Repository();

const adminSession: Session = {
  userId: adminId,
  email: "admin@example.test",
  fullName: "Administration",
  role: "platform_admin",
  schoolId: null,
  isDemo: true,
};
const directorSession: Session = {
  userId: directorId,
  email: "directeur@example.test",
  fullName: "Direction",
  role: "director",
  schoolId,
  isDemo: true,
};

beforeAll(() => {
  writeFileSync(store, fixture, "utf8");
  shared.repository.current = repository as never;
});

describe("actions annuelles V2.1", () => {
  it("refuse un motif d'exception trop court", async () => {
    shared.session.current = adminSession;
    const result = await submitV2Action({
      type: "setSchoolBillingOverride",
      schoolId,
      pricePerStudentAnnualXof: 400,
      studentBracketSize: null,
      minimumBracketStudents: null,
      reason: "ok",
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("10 caractères");
  });

  it("enregistre une exception avec un motif conforme et l'audit correspondant", async () => {
    shared.session.current = adminSession;
    const result = await submitV2Action({
      type: "setSchoolBillingOverride",
      schoolId,
      pricePerStudentAnnualXof: 400,
      studentBracketSize: null,
      minimumBracketStudents: null,
      reason: "accord commercial signé",
    });
    expect(result.ok).toBe(true);
    expect((await repository.getSchoolBillingOverride(schoolId))?.reason).toBe(
      "accord commercial signé",
    );
  });

  it("ne relance pas de checkout pour une année déjà payée", async () => {
    shared.session.current = directorSession;
    await repository.upsertSubscription({
      schoolId,
      academicYearId: null,
      academicYearLabel: "2026-2027",
      status: "active",
      trialEndsAt: null,
      periodStart: "2026-09-01",
      periodEnd: "2027-08-31",
      billedStudents: 200,
      billedAmountXof: 100_000,
    });
    const created = await repository.createAnnualInvoice({
      schoolId,
      academicYearLabel: "2026-2027",
      periodStart: "2026-09-01",
      periodEnd: "2027-08-31",
      amountXof: 100_000,
      billedStudents: 200,
      unitPriceXof: 500,
      bracketSize: 50,
      prorated: false,
    });
    await repository.setInvoiceGatewayReference(created!.id, "ref-payee");
    await repository.markAnnualInvoicePaid({
      providerEventId: "evt-paye",
      gatewayReference: "ref-payee",
    });

    const result = await submitV2Action({ type: "startCheckout" });
    expect(result.ok).toBe(true);
    expect(result.url).toBeUndefined();
    expect(result.notice).toContain("déjà payée");

    const after = await repository.getV2Snapshot(schoolId);
    expect(after.annualInvoices?.find((item) => item.id === created!.id)?.gatewayReference)
      .toBe("ref-payee");
  });
});
