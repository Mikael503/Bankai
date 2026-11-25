import { describe, expect, it } from "vitest";
import { formatAmountValue, formatXof, sumXof } from "@/lib/domain/money";

describe("formatage FCFA", () => {
  it("affiche un montant entier avec une espace et le suffixe", () => {
    expect(formatXof(10000)).toBe("10 000 FCFA");
    expect(formatXof(1250000)).toBe("1 250 000 FCFA");
  });

  it("fournit la valeur seule pour les modèles de messages", () => {
    expect(formatAmountValue(10000)).toBe("10 000");
  });

  it("additionne des montants entiers", () => {
    expect(sumXof([10000, -2500, 500])).toBe(8000);
  });
});
