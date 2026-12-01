import { describe, expect, it } from "vitest";
import { homeView } from "@/lib/domain/session";
import type { Session } from "@/lib/types";

const base: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  email: "compte@exemple.bj",
  fullName: "Compte Test",
  role: "secretary",
  schoolId: "22222222-2222-4222-8222-222222222222",
  isDemo: false,
};

describe("homeView", () => {
  it("affiche l'accueil public sans session", () => {
    expect(homeView(null)).toBe("landing");
  });

  it("affiche le tableau de bord pour un compte rattaché à une école", () => {
    expect(homeView(base)).toBe("dashboard");
  });

  it("affiche le tableau de bord pour un administrateur plateforme", () => {
    expect(homeView({ ...base, role: "platform_admin", schoolId: null })).toBe("dashboard");
  });

  it("explique l'absence de rattachement au lieu de boucler vers /admin", () => {
    expect(homeView({ ...base, schoolId: null })).toBe("unlinked_account");
    expect(homeView({ ...base, role: "director", schoolId: null })).toBe("unlinked_account");
  });
});
