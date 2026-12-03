import { describe, expect, it } from "vitest";
import { droitsParStatut, statusFromDb } from "@/lib/v2/status-rights";

describe("droitsParStatut", () => {
  it("essai : relances interdites, tout le reste autorisé", () => {
    const rights = droitsParStatut("essai");
    expect(rights.peutEnvoyerRelances).toBe(false);
    expect(rights.peutEnregistrerPaiements).toBe(true);
    expect(rights.peutModifierEleves).toBe(true);
    expect(rights.estEnLectureSeule).toBe(false);
    expect(rights.peutExporter).toBe(true);
  });

  it("actif : tout est autorisé", () => {
    const rights = droitsParStatut("actif");
    expect(rights).toEqual({
      peutEnregistrerPaiements: true,
      peutModifierEleves: true,
      peutEnvoyerRelances: true,
      estEnLectureSeule: false,
      peutConsulter: true,
      peutExporter: true,
    });
  });

  it("grace : tout est autorisé", () => {
    expect(droitsParStatut("grace").peutEnvoyerRelances).toBe(true);
    expect(droitsParStatut("grace").estEnLectureSeule).toBe(false);
  });

  it("lecture_seule : consultation et export seulement", () => {
    const rights = droitsParStatut("lecture_seule");
    expect(rights.estEnLectureSeule).toBe(true);
    expect(rights.peutConsulter).toBe(true);
    expect(rights.peutExporter).toBe(true);
    expect(rights.peutEnregistrerPaiements).toBe(false);
    expect(rights.peutModifierEleves).toBe(false);
    expect(rights.peutEnvoyerRelances).toBe(false);
  });

  it("projette les statuts de la base", () => {
    expect(statusFromDb("trial")).toBe("essai");
    expect(statusFromDb("active")).toBe("actif");
    expect(statusFromDb("to_renew")).toBe("actif");
    expect(statusFromDb("past_due")).toBe("grace");
    expect(statusFromDb("suspended")).toBe("lecture_seule");
    expect(statusFromDb(null)).toBe("essai");
  });
});
