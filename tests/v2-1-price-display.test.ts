import { describe, expect, it } from "vitest";
import { priceView } from "@/lib/v2/price-display";

const settings = {
  pricePerStudentAnnualXof: 500,
  studentBracketSize: 50,
  minimumBracketStudents: 150,
};

describe("calculateur de prix de l'accueil", () => {
  it.each([
    [100, 75_000],
    [150, 75_000],
    [151, 100_000],
    [200, 100_000],
    [201, 125_000],
    [300, 150_000],
    [301, 175_000],
  ])("affiche %i élèves à %i FCFA", (students, expected) => {
    expect(priceView(students, settings).amountXof).toBe(expected);
  });

  it("libelle la tranche et le prix mensuel", () => {
    expect(priceView(150, settings)).toMatchObject({
      billedStudents: 150,
      tranche: "jusqu'à 150 élèves",
      perMonthXof: 8_300,
    });
    expect(priceView(200, settings)).toMatchObject({
      billedStudents: 200,
      tranche: "151 à 200 élèves",
      perMonthXof: 11_100,
    });
  });
});
