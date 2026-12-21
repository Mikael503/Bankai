import { describe, expect, it } from "vitest";
import { readV2Config } from "@/lib/v2/config";

describe("configuration V2", () => {
  it("utilise les mocks et désactive l'envoi réel par défaut", () => {
    const config = readV2Config({});
    expect(config.productionSending).toBe(false);
    expect(config.whatsappAdapter).toBe("mock");
    expect(config.paymentGateway).toBe("mock");
    expect(config.allowedTestNumbers).toEqual([]);
  });

  it("ne tarifie rien quand les valeurs ne sont pas fournies", () => {
    const config = readV2Config({});
    expect(config.messageRateXof).toBe(0);
    expect(config.subscriptionPriceXof).toBe(0);
    expect(config.monthlyCap).toBe(100);
    expect(config.dailyCap).toBe(20);
    expect(config.graceDays).toBe(7);
  });

  it("normalise les numéros de test autorisés", () => {
    const config = readV2Config({ ALLOWED_TEST_NUMBERS: "+229 01 96 12 34 56, 2290196123457" });
    expect(config.allowedTestNumbers).toEqual(["+2290196123456", "+2290196123457"]);
  });

  it("n'active l'envoi que pour la valeur littérale true", () => {
    expect(readV2Config({ PRODUCTION_SENDING: "1" }).productionSending).toBe(false);
    expect(readV2Config({ PRODUCTION_SENDING: "true" }).productionSending).toBe(true);
  });

  it("ignore les valeurs numériques invalides", () => {
    const config = readV2Config({ TARIF_PAR_MESSAGE_XOF: "ab", DAILY_MESSAGE_CAP: "-5" });
    expect(config.messageRateXof).toBe(0);
    expect(config.dailyCap).toBe(20);
  });

  it("reconnaît la passerelle FedaPay explicite", () => {
    const config = readV2Config({
      PAYMENT_GATEWAY: "fedapay",
      PAYMENT_API_URL: "https://sandbox-api.fedapay.com/v1",
      PAYMENT_API_KEY: "sk_sandbox_test",
      PAYMENT_WEBHOOK_SECRET: "wh_sandbox_test",
    });
    expect(config.paymentGateway).toBe("fedapay");
    expect(config.paymentApiUrl).toBe("https://sandbox-api.fedapay.com/v1");
    expect(readV2Config({ PAYMENT_GATEWAY: "autre" }).paymentGateway).toBe("mock");
  });
});
