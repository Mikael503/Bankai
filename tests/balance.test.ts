import { describe, expect, it } from "vitest";
import { computeBalance } from "@/lib/domain/balance";

const today = new Date("2026-11-25T12:00:00.000Z");

function input(overrides: Partial<Parameters<typeof computeBalance>[0]> = {}): Parameters<typeof computeBalance>[0] {
  return {
    installments: [{ amountXof: 100000, dueDate: "2026-12-01" }],
    adjustments: [],
    payments: [],
    ...overrides,
  };
}

describe("calcul des soldes", () => {
  it("calcule dû, payé et solde", () => {
    const result = computeBalance(
      input({ payments: [{ amountXof: 30000, status: "valid" }, { amountXof: 90000, status: "reversed" }] }),
      today,
    );
    expect(result.totalDueXof).toBe(100000);
    expect(result.paidTotalXof).toBe(30000);
    expect(result.balanceXof).toBe(70000);
  });

  it("inclut les ajustements négatifs dans le dû", () => {
    const result = computeBalance(input({ adjustments: [{ amountXof: -5000 }] }), today);
    expect(result.totalDueXof).toBe(95000);
  });

  it("ne jamais rendre le montant en retard négatif", () => {
    const result = computeBalance(
      input({ installments: [{ amountXof: 10000, dueDate: "2026-10-01" }], payments: [{ amountXof: 10000, status: "valid" }] }),
      today,
    );
    expect(result.overdueXof).toBe(0);
    expect(result.status).toBe("Soldé");
  });
});

describe("statuts", () => {
  it("Soldé quand le solde est négatif ou nul", () => {
    expect(computeBalance(input({ payments: [{ amountXof: 100000, status: "valid" }] }), today).status).toBe("Soldé");
    expect(computeBalance(input({ payments: [{ amountXof: 120000, status: "valid" }] }), today).status).toBe("Soldé");
  });

  it("À jour quand rien n'est en retard", () => {
    expect(computeBalance(input(), today).status).toBe("À jour");
  });

  it("Partiel quand il y a du retard et un paiement", () => {
    const result = computeBalance(
      input({
        installments: [{ amountXof: 100000, dueDate: "2026-10-01" }],
        payments: [{ amountXof: 20000, status: "valid" }],
      }),
      today,
    );
    expect(result.status).toBe("Partiel");
    expect(result.overdueXof).toBe(80000);
  });

  it("En retard quand il y a du retard et aucun paiement", () => {
    expect(computeBalance(input({ installments: [{ amountXof: 100000, dueDate: "2026-10-01" }] }), today).status).toBe("En retard");
  });

  it("utilise le fuseau Africa/Porto-Novo", () => {
    const justAfterMidnightLocal = new Date("2026-09-30T23:30:00.000Z");
    const result = computeBalance(input({ installments: [{ amountXof: 1000, dueDate: "2026-10-01" }] }), justAfterMidnightLocal);
    expect(result.overdueXof).toBe(0);
  });
});
