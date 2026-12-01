import { describe, expect, it } from "vitest";
import {
  academicYearLabel,
  priceForStudents,
  prorateAnnualAmount,
  resolveAnnualSettings,
  shouldWarnBracketChange,
} from "@/lib/v2/annual-pricing";

const base = {
  pricePerStudentAnnualXof: 500,
  studentBracketSize: 50,
  minimumBracketStudents: 150,
};

describe("priceForStudents", () => {
  it.each([
    [0, 75_000],
    [1, 75_000],
    [99, 75_000],
    [100, 75_000],
    [150, 75_000],
    [151, 100_000],
    [200, 100_000],
    [201, 125_000],
    [250, 125_000],
    [251, 150_000],
    [300, 150_000],
    [301, 175_000],
    [500, 250_000],
    [501, 275_000],
  ])("calcule le prix de %i élèves", (students, expected) => {
    expect(priceForStudents({ students, ...base }).amountXof).toBe(expected);
  });

  it("respecte un tarif et une tranche modifiés", () => {
    expect(
      priceForStudents({
        students: 201,
        pricePerStudentAnnualXof: 500,
        studentBracketSize: 25,
        minimumBracketStudents: 100,
      }),
    ).toEqual({ billedStudents: 225, bracketCount: 9, amountXof: 112_500 });
  });

  it("applique une exception par école", () => {
    const override = {
      schoolId: "ecole-1",
      pricePerStudentAnnualXof: 400,
      studentBracketSize: null,
      minimumBracketStudents: null,
      reason: "Convention pluriannuelle signée le 12/01/2026.",
      createdBy: "admin-1",
      createdAt: "2026-01-12T00:00:00.000Z",
    };
    const resolved = resolveAnnualSettings(
      {
        ...base,
        bracketChangeThresholdPercent: 20,
        trialDays: 30,
        refundDays: 30,
        graceDays: 30,
        renewalNoticeDays: 30,
      },
      override,
    );
    expect(resolved.pricePerStudentAnnualXof).toBe(400);
    expect(priceForStudents({ students: 150, ...resolved }).amountXof).toBe(60_000);
  });
});

describe("prorateAnnualAmount", () => {
  it("arrondit au multiple de 100 FCFA supérieur", () => {
    expect(
      prorateAnnualAmount({ annualAmountXof: 75_000, daysUsed: 1, totalDays: 365 }).amountXof,
    ).toBe(300);
    expect(
      prorateAnnualAmount({ annualAmountXof: 75_000, daysUsed: 365, totalDays: 365 }).amountXof,
    ).toBe(75_000);
  });

  it("rejette une période invalide", () => {
    expect(() =>
      prorateAnnualAmount({ annualAmountXof: 75_000, daysUsed: 0, totalDays: 0 }),
    ).toThrow();
  });
});

describe("academicYearLabel", () => {
  it("forme un libellé stable", () => {
    expect(academicYearLabel("2026-09-01", "2027-08-31")).toBe("2026-2027");
  });
});

describe("shouldWarnBracketChange", () => {
  it("n’alerte pas à 20 % exactement mais alerte au-delà", () => {
    expect(
      shouldWarnBracketChange({ billedStudents: 150, actualStudents: 180, thresholdPercent: 20 }),
    ).toBe(false);
    expect(
      shouldWarnBracketChange({ billedStudents: 150, actualStudents: 181, thresholdPercent: 20 }),
    ).toBe(true);
  });
});
