import { describe, expect, it } from "vitest";
import { priceView } from "@/lib/v2/price-display";

const settings = {
  pricePerStudentAnnualXof: 450,
  studentBracketSize: 50,
  minimumBracketStudents: 150,
};

describe("calculateur de prix de l'accueil", () => {
  it.each([
    [100, 67_500],
    [150, 67_500],
    [200, 90_000],
    [201, 112_500],
  ])("affiche %i élèves à %i FCFA", (students, expected) => {
    expect(priceView(students, settings).amountXof).toBe(expected);
  });

  it("libelle la tranche et le prix mensuel", () => {
    expect(priceView(150, settings)).toMatchObject({
      billedStudents: 150,
      tranche: "jusqu'à 150 élèves",
      perMonthXof: 7_500,
    });
    expect(priceView(200, settings)).toMatchObject({
      billedStudents: 200,
      tranche: "151 à 200 élèves",
      perMonthXof: 10_000,
    });
  });
});
