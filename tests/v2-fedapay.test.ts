import { describe, expect, it } from "vitest";
import { classifyFedaPayEvent } from "@/lib/v2/fedapay";

describe("événements FedaPay", () => {
  it("classe un paiement approuvé avec ses métadonnées", () => {
    expect(
      classifyFedaPayEvent({
        name: "transaction.approved",
        entity: {
          id: 565024,
          reference: "trx_1",
          amount: 100_000,
          custom_metadata: { school_id: "school-1", invoice_id: "invoice-1" },
        },
      }),
    ).toEqual({
      kind: "succeeded",
      providerEventId: "fedapay:trx_1",
      gatewayReference: "trx_1",
      schoolId: "school-1",
      invoiceId: "invoice-1",
      amountXof: 100_000,
    });
  });

  it("déduplique approved et transferred sur la même transaction", () => {
    const approved = classifyFedaPayEvent({
      name: "transaction.approved",
      entity: { id: 1, reference: "trx_2", amount: 10_000 },
    });
    const transferred = classifyFedaPayEvent({
      name: "transaction.transferred",
      entity: { id: 1, reference: "trx_2", amount: 10_000 },
    });
    expect(approved.kind).toBe("succeeded");
    expect(transferred.kind).toBe("succeeded");
    if (approved.kind === "succeeded" && transferred.kind === "succeeded") {
      expect(transferred.providerEventId).toBe(approved.providerEventId);
    }
  });

  it("distingue un échec et ignore les autres événements", () => {
    expect(
      classifyFedaPayEvent({
        name: "transaction.declined",
        entity: { id: 2, reference: "trx_3", amount: 10_000 },
      }),
    ).toMatchObject({
      kind: "failed",
      providerEventId: "fedapay:transaction.declined:trx_3",
      gatewayReference: "trx_3",
    });
    expect(classifyFedaPayEvent({ name: "transaction.created" })).toEqual({ kind: "ignored" });
    expect(classifyFedaPayEvent({ name: "customer.updated" })).toEqual({ kind: "ignored" });
  });

  it("rejette un événement de paiement sans transaction", () => {
    expect(classifyFedaPayEvent({ name: "transaction.approved" })).toEqual({ kind: "invalid" });
    expect(
      classifyFedaPayEvent({ name: "transaction.approved", entity: { amount: 10_000 } }),
    ).toEqual({ kind: "invalid" });
  });

  it("tolère des métadonnées absentes ou vides", () => {
    expect(
      classifyFedaPayEvent({
        name: "transaction.approved",
        entity: { reference: "trx_4", amount: 10_000, custom_metadata: null },
      }),
    ).toMatchObject({ kind: "succeeded", gatewayReference: "trx_4" });
    expect(
      classifyFedaPayEvent({
        name: "transaction.approved",
        entity: { reference: "trx_5", amount: 10_000, custom_metadata: [] },
      }),
    ).toMatchObject({ kind: "succeeded", gatewayReference: "trx_5" });
  });
});
