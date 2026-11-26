import { describe, expect, it } from "vitest";
import { createPaymentGateway, MockPaymentGateway } from "@/lib/v2/gateways/payment";

describe("passerelle de paiement V2", () => {
  it("crée une session mock sans réseau", async () => {
    const result = await new MockPaymentGateway().createCheckout({
      schoolId: "s1",
      invoiceId: "inv1",
      amountXof: 10_000,
    });
    expect(result.ok).toBe(true);
    expect(result.reference).toContain("mock-");
    expect(result.url).toBe("/abonnement?paid=1");
  });

  it("reste en mock quand la passerelle est vide", () => {
    const gateway = createPaymentGateway({ gateway: "http", url: "", apiKey: "" });
    expect(gateway.key).toBe("http");
    expect(createPaymentGateway({ gateway: "mock", url: "", apiKey: "" }).key).toBe("mock");
  });
});
