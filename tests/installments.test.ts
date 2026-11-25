import { describe, expect, it } from "vitest";
import {
  allocatePaymentsToInstallments,
  generateDueDates,
  generateInstallmentAmounts,
  remainingByInstallment,
} from "@/lib/domain/installments";

describe("génération des échéances", () => {
  it("répartit également et place le reste sur la dernière tranche", () => {
    expect(generateInstallmentAmounts(100000, 3)).toEqual([33333, 33333, 33334]);
    expect(generateInstallmentAmounts(101, 10)).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 11]);
  });

  it("accepte les bornes 1 et 10", () => {
    expect(generateInstallmentAmounts(5000, 1)).toEqual([5000]);
    expect(generateInstallmentAmounts(5000, 10)).toHaveLength(10);
  });

  it("rejette les valeurs hors périmètre", () => {
    expect(() => generateInstallmentAmounts(100, 0)).toThrow();
    expect(() => generateInstallmentAmounts(100, 11)).toThrow();
    expect(() => generateInstallmentAmounts(10.5, 2)).toThrow();
  });

  it("génère des dates successives sans décalage de fuseau", () => {
    expect(generateDueDates("2026-10-01", 3, 30)).toEqual(["2026-10-01", "2026-10-31", "2026-11-30"]);
  });
});

describe("imputation des paiements", () => {
  const installments = [
    { id: "a", dueDate: "2026-10-01", amountXof: 30000, position: 2 },
    { id: "b", dueDate: "2026-09-01", amountXof: 20000, position: 1 },
    { id: "c", dueDate: "2026-11-01", amountXof: 50000, position: 3 },
  ];

  it("impute d'abord à l'échéance la plus ancienne", () => {
    expect(allocatePaymentsToInstallments(installments, 25000)).toEqual({ b: 20000, a: 5000, c: 0 });
  });

  it("calcule le restant dû par échéance", () => {
    expect(remainingByInstallment(installments, 25000)).toEqual({ a: 25000, b: 0, c: 50000 });
  });

  it("ignore un montant négatif et ne dépasse pas le dû", () => {
    expect(allocatePaymentsToInstallments(installments, -100)).toEqual({ b: 0, a: 0, c: 0 });
    expect(allocatePaymentsToInstallments(installments, 200000)).toEqual({ b: 20000, a: 30000, c: 50000 });
  });
});
