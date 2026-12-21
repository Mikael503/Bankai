import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPaymentGateway,
  FedaPayPaymentGateway,
  MockPaymentGateway,
} from "@/lib/v2/gateways/payment";

afterEach(() => {
  vi.unstubAllGlobals();
});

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
    expect(createPaymentGateway({ gateway: "fedapay", url: "", apiKey: "" }).key).toBe("fedapay");
  });

  it("crée une transaction FedaPay avec métadonnées et lien de paiement", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        requests.push({ url, init });
        return new Response(
          JSON.stringify({
            "v1/transaction": {
              id: 565024,
              reference: "trx_test_1",
              payment_url: "https://sandbox-process.fedapay.com/pay-1",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );

    const gateway = new FedaPayPaymentGateway(
      "https://sandbox-api.fedapay.com/v1/",
      "sk_sandbox_test",
      "https://schoolhub-bj.vercel.app/abonnement?paid=1",
    );
    const result = await gateway.createCheckout({
      schoolId: "ecole-1",
      invoiceId: "facture-1",
      amountXof: 100_000,
      description: "Licence SchoolHub",
    });

    expect(result).toEqual({
      ok: true,
      reference: "trx_test_1",
      url: "https://sandbox-process.fedapay.com/pay-1",
    });
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://sandbox-api.fedapay.com/v1/transactions");
    expect(requests[0].init?.method).toBe("POST");
    expect(requests[0].init?.headers).toMatchObject({
      "content-type": "application/json",
      authorization: "Bearer sk_sandbox_test",
    });
    expect(JSON.parse(String(requests[0].init?.body))).toEqual({
      description: "Licence SchoolHub",
      amount: 100_000,
      currency: { iso: "XOF" },
      callback_url: "https://schoolhub-bj.vercel.app/abonnement?paid=1",
      custom_metadata: { school_id: "ecole-1", invoice_id: "facture-1" },
    });
  });

  it("demande un jeton de paiement quand la transaction n'a pas de payment_url", async () => {
    const requests: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      requests.push(url);
      if (url.endsWith("/transactions")) {
        return new Response(
          JSON.stringify({
            "v1/transaction": { id: 4242, reference: "trx_test_2" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          token: "jeton",
          url: "https://sandbox-process.fedapay.com/pay-2",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await new FedaPayPaymentGateway(
      "https://sandbox-api.fedapay.com/v1",
      "sk_sandbox_test",
    ).createCheckout({ schoolId: "ecole-1", invoiceId: "facture-2", amountXof: 30_000 });

    expect(result).toEqual({
      ok: true,
      reference: "trx_test_2",
      url: "https://sandbox-process.fedapay.com/pay-2",
    });
    expect(requests).toEqual([
      "https://sandbox-api.fedapay.com/v1/transactions",
      "https://sandbox-api.fedapay.com/v1/transactions/4242/token",
    ]);
  });

  it("refuse une configuration absente, un montant invalide et une erreur fournisseur", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(
      await new FedaPayPaymentGateway("", "sk_sandbox_test").createCheckout({
        schoolId: "s1",
        invoiceId: "inv1",
        amountXof: 1_000,
      }),
    ).toEqual({ ok: false, error: "Passerelle de paiement non configurée." });
    expect(
      await new FedaPayPaymentGateway("https://sandbox-api.fedapay.com/v1", "sk_test").createCheckout({
        schoolId: "s1",
        invoiceId: "inv1",
        amountXof: 0,
      }),
    ).toEqual({ ok: false, error: "Montant de paiement invalide." });
    expect(
      await new FedaPayPaymentGateway("https://sandbox-api.fedapay.com/v1", "sk_test").createCheckout({
        schoolId: "s1",
        invoiceId: "inv1",
        amountXof: 1_000,
      }),
    ).toEqual({ ok: false, error: "Paiement indisponible." });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuse une réponse FedaPay incomplète", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ "v1/transaction": { id: 1 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const result = await createPaymentGateway({
      gateway: "fedapay",
      url: "https://sandbox-api.fedapay.com/v1",
      apiKey: "sk_test",
    }).createCheckout({ schoolId: "s1", invoiceId: "inv1", amountXof: 1_000 });
    expect(result).toEqual({ ok: false, error: "Réponse de paiement invalide." });
  });
});
