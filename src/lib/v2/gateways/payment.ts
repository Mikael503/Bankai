export interface CheckoutInput {
  schoolId: string;
  invoiceId: string;
  amountXof: number;
}

export interface CheckoutResult {
  ok: boolean;
  reference?: string;
  url?: string;
  error?: string;
}

export interface PaymentGateway {
  readonly key: "mock" | "http";
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
}

/** Adaptateur par défaut : aucune connexion réseau, aucun paiement réel. */
export class MockPaymentGateway implements PaymentGateway {
  readonly key = "mock" as const;

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    return {
      ok: true,
      reference: `mock-${input.invoiceId}-${input.amountXof}`,
      url: "/abonnement?paid=1",
    };
  }
}

export class HttpPaymentGateway implements PaymentGateway {
  readonly key = "http" as const;

  constructor(
    private readonly url: string,
    private readonly apiKey: string,
  ) {}

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    if (!this.url || !this.apiKey) {
      return { ok: false, error: "Passerelle de paiement non configurée." };
    }
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify(input),
    });
    if (!response.ok) return { ok: false, error: "Paiement indisponible." };
    const body = (await response.json()) as { reference: string; checkout_url: string };
    return { ok: true, reference: body.reference, url: body.checkout_url };
  }
}

export function createPaymentGateway(config: {
  gateway: "mock" | "http";
  url: string;
  apiKey: string;
}): PaymentGateway {
  if (config.gateway === "http") return new HttpPaymentGateway(config.url, config.apiKey);
  return new MockPaymentGateway();
}
