import { describe, expect, it } from "vitest";
import { computeDashboard } from "@/lib/domain/report";
import type { Payment } from "@/lib/types";
import { makeSnapshot, TODAY } from "./helpers";

function payment(id: string, amountXof: number, status: Payment["status"] = "valid"): Payment {
  return {
    id,
    schoolId: "school-1",
    studentId: "student-1",
    paidAt: "2026-11-20",
    amountXof,
    method: "cash",
    reference: null,
    recordedBy: "u1",
    status,
    reversedOf: null,
    reversalReason: null,
    createdAt: "2026-11-20T10:00:00.000Z",
  };
}

describe("tableau de bord", () => {
  it("agrège les totaux et les retards par classe", () => {
    const dashboard = computeDashboard(makeSnapshot(), TODAY);

    expect(dashboard.totalExpectedXof).toBe(40000);
    expect(dashboard.totalCollectedXof).toBe(0);
    expect(dashboard.remainingXof).toBe(40000);
    expect(dashboard.overdueXof).toBe(40000);
    expect(dashboard.overdueStudents).toBe(1);
    expect(dashboard.lateByClass).toEqual([{ className: "6e", overdueXof: 40000, students: 1 }]);
  });

  it("ignore les paiements annulés dans les encaissements et l'historique", () => {
    const snapshot = makeSnapshot({
      payments: [payment("p1", 10000), payment("p2", 50000, "reversed")],
    });
    const dashboard = computeDashboard(snapshot, TODAY);

    expect(dashboard.totalCollectedXof).toBe(10000);
    expect(dashboard.remainingXof).toBe(30000);
    expect(dashboard.overdueXof).toBe(30000);
    expect(dashboard.recentPayments.map((item) => item.id)).toEqual(["p1"]);
  });

  it("exclut les élèves archivés des totaux", () => {
    const snapshot = makeSnapshot({
      students: [{ ...makeSnapshot().students[0], status: "left" }],
    });
    const dashboard = computeDashboard(snapshot, TODAY);

    expect(dashboard.totalExpectedXof).toBe(0);
    expect(dashboard.remainingXof).toBe(0);
    expect(dashboard.overdueStudents).toBe(0);
    expect(dashboard.lateByClass).toEqual([]);
  });
});
