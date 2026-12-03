import { describe, expect, it } from "vitest";
import { selectPurgeCandidates } from "@/lib/v2/purge";

const base = {
  subscriptionStatus: "suspended",
  licencePaidAt: null as string | null,
  trialEndsAt: "2026-12-31" as string | null,
  deletionMarkedAt: null as string | null,
};

describe("sélection de purge", () => {
  it("ne sélectionne rien avant le jour 60", () => {
    expect(
      selectPurgeCandidates([{ ...base, schoolId: "a" }], "2027-02-28"),
    ).toEqual([]);
  });

  it("sélectionne une école au jour 60", () => {
    expect(
      selectPurgeCandidates([{ ...base, schoolId: "a" }], "2027-03-01"),
    ).toEqual(["a"]);
  });

  it("n'inclut jamais une école ayant payé sa licence", () => {
    expect(
      selectPurgeCandidates(
        [{ ...base, schoolId: "a", licencePaidAt: "2027-01-05" }],
        "2027-03-01",
      ),
    ).toEqual([]);
  });

  it("retire de la liste une école qui paie au jour 50", () => {
    const schools = [
      { ...base, schoolId: "a", licencePaidAt: "2027-02-19" },
      { ...base, schoolId: "b" },
    ];
    expect(selectPurgeCandidates(schools, "2027-03-01")).toEqual(["b"]);
  });

  it("exclut les statuts d'accès actif même sans date de licence", () => {
    expect(
      selectPurgeCandidates(
        [{ ...base, schoolId: "a", subscriptionStatus: "active" }],
        "2027-03-01",
      ),
    ).toEqual([]);
  });
});
