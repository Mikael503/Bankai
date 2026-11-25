import { describe, expect, it } from "vitest";
import { DEFAULT_PHONE_CONFIG, maskPhone, normalizeBeninPhone } from "@/lib/domain/phone";

describe("normalisation des numéros béninois", () => {
  it("accepte le format international à 10 chiffres", () => {
    expect(normalizeBeninPhone("+229 01 96 12 34 56")).toMatchObject({
      ok: true,
      e164: "+2290196123456",
    });
    expect(normalizeBeninPhone("+2290196123456")).toMatchObject({ ok: true, e164: "+2290196123456" });
  });

  it("tolère espaces, tirets, points et 00229", () => {
    expect(normalizeBeninPhone("00229 01-96-12-34-56")).toMatchObject({ ok: true, e164: "+2290196123456" });
    expect(normalizeBeninPhone("229.01.96.12.34.56")).toMatchObject({ ok: true, e164: "+2290196123456" });
  });

  it("convertit les anciens numéros à 8 chiffres", () => {
    const result = normalizeBeninPhone("97 12 34 56");
    expect(result).toMatchObject({ ok: true, e164: "+2290197123456" });
    if (result.ok) expect(result.note).toContain("Ancien numéro");
    expect(normalizeBeninPhone("+229 97 12 34 56")).toMatchObject({ ok: true, e164: "+2290197123456" });
  });

  it("accepte les séries 02 à 09 et 2/4/5/8/9 à 10 chiffres", () => {
    expect(normalizeBeninPhone("01 40 12 34 56").ok).toBe(true);
    expect(normalizeBeninPhone("02 40 12 34 56").ok).toBe(true);
    expect(normalizeBeninPhone("97 12 34 56 78").ok).toBe(true);
  });

  it("signale les numéros invalides", () => {
    expect(normalizeBeninPhone("+33 6 12 34 56 78").ok).toBe(false);
    expect(normalizeBeninPhone("123").ok).toBe(false);
    expect(normalizeBeninPhone("").ok).toBe(false);
    expect(normalizeBeninPhone("01 96 12").ok).toBe(false);
  });

  it("permet une configuration d'indicatif différente", () => {
    expect(normalizeBeninPhone("+229 01 96 12 34 56", { ...DEFAULT_PHONE_CONFIG, countryCallingCode: "228" }).ok).toBe(false);
  });

  it("masque les numéros dans les journaux", () => {
    expect(maskPhone("+229 01 96 12 34 56")).not.toContain("96123456");
    expect(maskPhone("+229 01 96 12 34 56")).toContain("••••");
  });
});
