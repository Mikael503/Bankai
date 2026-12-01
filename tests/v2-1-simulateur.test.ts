import { describe, expect, it } from "vitest";
import { priceForStudents } from "@/lib/v2/annual-pricing";

describe("simulateur public", () => {
  const settings = {
    pricePerStudentAnnualXof: 500,
    studentBracketSize: 50,
    minimumBracketStudents: 150,
  };

  it("retourne la grille sans session ni stockage", () => {
    expect(priceForStudents({ students: 251, ...settings }).amountXof).toBe(150_000);
  });

  it("applique le plancher de 150 élèves même à zéro", () => {
    expect(priceForStudents({ students: 0, ...settings })).toMatchObject({
      billedStudents: 150,
      amountXof: 75_000,
    });
  });

  it("facture la tranche commencée sans dégressivité", () => {
    expect(priceForStudents({ students: 501, ...settings })).toMatchObject({
      billedStudents: 550,
      amountXof: 275_000,
    });
  });
});
