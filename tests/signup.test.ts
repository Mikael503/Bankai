import { describe, expect, it } from "vitest";
import {
  isHoneypotFilled,
  SIGNUP_GENERIC_ERROR,
  SIGNUP_WHATSAPP_DUPLICATE,
  signupSchema,
} from "@/lib/v2/signup";

const valid = {
  schoolName: "École Les Palmiers",
  city: "Cotonou",
  directorName: "Awa Dossou",
  whatsappPhone: "01 96 12 34 56",
  email: "Direction@Ecole.bj",
  password: "motdepasse",
  acceptedTerms: true as const,
  website: "",
};

describe("inscription libre", () => {
  it("accepte une inscription valide et normalise le numéro et l'e-mail", () => {
    const parsed = signupSchema.parse(valid);
    expect(parsed.email).toBe("direction@ecole.bj");
    expect(parsed.whatsappPhone).toBe("+2290196123456");
  });

  it("refuse un numéro béninois invalide", () => {
    const result = signupSchema.safeParse({ ...valid, whatsappPhone: "12 34" });
    expect(result.success).toBe(false);
  });

  it("accepte un ancien numéro à 8 chiffres", () => {
    const parsed = signupSchema.parse({ ...valid, whatsappPhone: "96123456" });
    expect(parsed.whatsappPhone).toBe("+2290196123456");
  });

  it("refuse un mot de passe de moins de 8 caractères", () => {
    const result = signupSchema.safeParse({ ...valid, password: "court" });
    expect(result.success).toBe(false);
  });

  it("refuse l'absence d'acceptation des conditions", () => {
    const result = signupSchema.safeParse({ ...valid, acceptedTerms: false });
    expect(result.success).toBe(false);
  });

  it("détecte le honeypot rempli", () => {
    expect(isHoneypotFilled("")).toBe(false);
    expect(isHoneypotFilled("   ")).toBe(false);
    expect(isHoneypotFilled("robot")).toBe(true);
  });

  it("fournit un message générique pour l'e-mail et un message clair pour le WhatsApp", () => {
    expect(SIGNUP_GENERIC_ERROR.toLowerCase()).not.toContain("existe");
    expect(SIGNUP_GENERIC_ERROR.toLowerCase()).not.toContain("cette adresse");
    expect(SIGNUP_WHATSAPP_DUPLICATE).toContain("déjà utilisé");
  });
});
