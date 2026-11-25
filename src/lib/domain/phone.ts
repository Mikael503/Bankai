export interface PhoneConfig {
  countryCallingCode: string;
  nationalPrefix: string;
  allowLegacyEightDigits: boolean;
}

export const DEFAULT_PHONE_CONFIG: PhoneConfig = {
  countryCallingCode: "229",
  nationalPrefix: "01",
  allowLegacyEightDigits: true,
};

export type PhoneResult =
  | { ok: true; e164: string; national: string; note?: string }
  | { ok: false; error: string };

export function phoneConfigFromEnv(env: NodeJS.ProcessEnv = process.env): PhoneConfig {
  return {
    countryCallingCode: env.BJ_COUNTRY_CALLING_CODE || DEFAULT_PHONE_CONFIG.countryCallingCode,
    nationalPrefix: env.BJ_NATIONAL_PREFIX || DEFAULT_PHONE_CONFIG.nationalPrefix,
    allowLegacyEightDigits: DEFAULT_PHONE_CONFIG.allowLegacyEightDigits,
  };
}

/**
 * Normalise un numéro béninois en E.164.
 * Tolère espaces, tirets, points, parenthèses, +229, 00229 et les anciens numéros à 8 chiffres.
 */
export function normalizeBeninPhone(raw: string, config: PhoneConfig = DEFAULT_PHONE_CONFIG): PhoneResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Numéro de téléphone manquant." };

  const cc = config.countryCallingCode.replace(/\D/g, "");
  let value = trimmed;

  if (value.startsWith("+")) {
    value = value.slice(1);
    if (value.startsWith(cc)) value = value.slice(cc.length);
  } else if (value.startsWith(`00${cc}`)) {
    value = value.slice(cc.length + 2);
  } else {
    const digitsOnly = value.replace(/\D/g, "");
    if (digitsOnly.startsWith(cc) && (digitsOnly.length === cc.length + 8 || digitsOnly.length === cc.length + 10)) {
      value = value.replace(/\D/g, "").slice(cc.length);
    }
  }

  const digits = value.replace(/\D/g, "");
  const tenDigitPattern = new RegExp(`^(0[1-9]\\d{8}|[24589]\\d{9})$`);
  const legacyPattern = /^[2-69]\d{7}$/;

  if (digits.length === 10 && tenDigitPattern.test(digits)) {
    return { ok: true, e164: `+${cc}${digits}`, national: digits };
  }

  if (digits.length === 8 && config.allowLegacyEightDigits && legacyPattern.test(digits)) {
    const national = `${config.nationalPrefix}${digits}`;
    return {
      ok: true,
      e164: `+${cc}${national}`,
      national,
      note: "Ancien numéro à 8 chiffres converti avec le préfixe 01.",
    };
  }

  return {
    ok: false,
    error: "Numéro invalide. Utilisez 10 chiffres (ex. 01 96 12 34 56) ou un ancien numéro à 8 chiffres.",
  };
}

/** N'écrira jamais un numéro complet dans un journal applicatif. */
export function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `${digits.slice(0, 2)}••••${digits.slice(-2)}`;
}
