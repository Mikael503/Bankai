import type { V2Config } from "./types";

function intEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value ?? "");
  if (value === undefined || value.trim() === "") return fallback;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function normalizeNumbers(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.replace(/[^\d+]/g, ""))
    .map((item) => (item.startsWith("+") ? item : `+${item}`))
    .filter((item) => item.length > 1);
}

/** Lecture centralisée de la configuration V2, sans exposer les secrets au client. */
export function readV2Config(
  env: Record<string, string | undefined> = process.env,
): V2Config {
  return {
    productionSending: env.PRODUCTION_SENDING === "true",
    allowedTestNumbers: normalizeNumbers(env.ALLOWED_TEST_NUMBERS),
    whatsappAdapter:
      env.WHATSAPP_ADAPTER === "meta"
        ? "meta"
        : env.WHATSAPP_ADAPTER === "http"
          ? "http"
          : "mock",
    whatsappApiUrl: env.WHATSAPP_API_URL ?? "",
    whatsappApiToken: env.WHATSAPP_API_TOKEN ?? "",
    whatsappPhoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID ?? "",
    whatsappTemplateLanguage: env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "fr",
    paymentGateway:
      env.PAYMENT_GATEWAY === "fedapay"
        ? "fedapay"
        : env.PAYMENT_GATEWAY === "http"
          ? "http"
          : "mock",
    paymentApiUrl: env.PAYMENT_API_URL ?? "",
    paymentApiKey: env.PAYMENT_API_KEY ?? "",
    messageRateXof: intEnv(env.TARIF_PAR_MESSAGE_XOF, 0),
    subscriptionPriceXof: intEnv(env.PRIX_ABONNEMENT_MENSUEL_XOF, 0),
    monthlyCap: intEnv(env.PLAFOND_MESSAGES_PAR_ECOLE_PAR_MOIS, 100),
    dailyCap: intEnv(env.DAILY_MESSAGE_CAP, 20),
    graceDays: intEnv(env.GRACE_DAYS, 7),
    retentionEventsDays: intEnv(env.RETENTION_EVENTS_DAYS, 90),
    retentionConsentMonths: intEnv(env.RETENTION_CONSENT_MONTHS, 24),
    rateLimitWindowSeconds: intEnv(env.RATE_LIMIT_WINDOW_SECONDS, 60) || 60,
    rateLimitMaxRequests: intEnv(env.RATE_LIMIT_MAX_REQUESTS, 30) || 30,
    cronSecret: env.CRON_SECRET ?? "",
    whatsappWebhookSecret: env.WHATSAPP_WEBHOOK_SECRET ?? "",
    whatsappWebhookVerifyToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "",
    paymentWebhookSecret: env.PAYMENT_WEBHOOK_SECRET ?? "",
  };
}
