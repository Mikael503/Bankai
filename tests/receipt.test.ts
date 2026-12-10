import { describe, expect, it } from "vitest";
import {
  appUrlFromEnv,
  receiptNumber,
  receiptToken,
  receiptUrl,
  receiptYear,
} from "@/lib/v2/receipt";

describe("reçus de paiement : règles pures", () => {
  it("génère un jeton opaque et imprévisible", () => {
    const token = receiptToken();
    expect(token.length).toBeGreaterThanOrEqual(16);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(receiptToken()).not.toBe(token);
  });

  it("nettoie un jeton fourni par un générateur externe", () => {
    expect(receiptToken(() => "abc/def+ghi==").length).toBeGreaterThanOrEqual(16);
    expect(receiptToken(() => "abc/def+ghi==")).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("numérote les reçus par année avec cinq chiffres", () => {
    expect(receiptNumber(2026, 1)).toBe("REC-2026-00001");
    expect(receiptNumber(2026, 42)).toBe("REC-2026-00042");
    expect(receiptNumber(2026, 0)).toBe("REC-2026-00001");
  });

  it("déduit l'année civile de la date métier", () => {
    expect(receiptYear("2026-12-31")).toBe(2026);
    expect(receiptYear("2027-01-01")).toBe(2027);
  });

  it("construit un lien public sans double slash", () => {
    expect(receiptUrl("https://ecole.example/", "jeton")).toBe(
      "https://ecole.example/recu/jeton",
    );
    expect(receiptUrl("http://localhost:3001", "a b")).toBe(
      "http://localhost:3001/recu/a%20b",
    );
  });

  it("lit APP_URL avec repli local", () => {
    expect(appUrlFromEnv({ APP_URL: "https://ecole.example/" })).toBe(
      "https://ecole.example",
    );
    expect(appUrlFromEnv({})).toBe("http://localhost:3000");
  });
});
