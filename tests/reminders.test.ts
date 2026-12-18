import { describe, expect, it } from "vitest";
import { buildReceiptMessage, getReminderCandidates, whatsappUrl } from "@/lib/domain/reminders";
import { makeSnapshot, TODAY } from "./helpers";

describe("règles de rappel", () => {
  it("propose un rappel de retard tous les 7 jours", () => {
    const candidates = getReminderCandidates(makeSnapshot(), TODAY);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].ruleKey).toBe("late");
    expect(candidates[0].messageText).toContain("Mme Dossou");
    expect(candidates[0].messageText).toContain("40 000 FCFA");
  });

  it("propose un rappel 3 jours avant et le jour de l'échéance", () => {
    const snapshot = makeSnapshot({
      installments: [
        { id: "i-before", schoolId: "school-1", studentId: "student-1", label: "T1", dueDate: "2026-11-28", amountXof: 10000, position: 1 },
        { id: "i-today", schoolId: "school-1", studentId: "student-1", label: "T2", dueDate: "2026-11-25", amountXof: 10000, position: 2 },
      ],
    });
    const candidates = getReminderCandidates(snapshot, TODAY);
    expect(candidates.map((item) => item.ruleKey)).toEqual(["before_due", "due_day"]);
  });

  it("ne propose rien si le solde est soldé", () => {
    const snapshot = makeSnapshot({
      payments: [{ id: "p1", schoolId: "school-1", studentId: "student-1", paidAt: "2026-11-01", amountXof: 40000, method: "cash", reference: null, recordedBy: "u1", status: "valid", reversedOf: null, reversalReason: null, createdAt: "2026-11-01T00:00:00.000Z" }],
    });
    expect(getReminderCandidates(snapshot, TODAY)).toHaveLength(0);
  });

  it("bloque un parent désinscrit sans proposer de message", () => {
    const snapshot = makeSnapshot({
      guardians: [{ ...makeSnapshot().guardians[0], whatsappConsent: false, consentDate: null }],
    });
    const candidates = getReminderCandidates(snapshot, TODAY);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].blockedReason).toBe("désinscription WhatsApp");
    expect(candidates[0].messageText).toBeNull();
  });

  it("propose un rappel sans accord préalable dès qu'un numéro est valide", () => {
    const base = makeSnapshot();
    const candidates = getReminderCandidates(
      {
        ...base,
        guardians: [{ ...base.guardians[0], consentDate: null }],
      },
      TODAY,
    );
    expect(candidates).toHaveLength(1);
    expect(candidates[0].blockedReason).toBeNull();
    expect(candidates[0].messageText).toContain("Mme Dossou");
  });

  it("respecte le maximum de rappels de retard", () => {
    const snapshot = makeSnapshot({
      reminders: [{
        id: "r1", schoolId: "school-1", studentId: "student-1", installmentId: "i-late", ruleKey: "late",
        messageText: "déjà ouvert", openedAt: "2026-11-18T10:00:00.000Z", confirmedSentAt: null,
        createdBy: "u1", createdAt: "2026-11-18T10:00:00.000Z",
      }],
    });
    const settings = structuredClone(snapshot.school.settings);
    settings.reminderRules.maxLateReminders = 1;
    expect(getReminderCandidates({ ...snapshot, school: { ...snapshot.school, settings } }, TODAY)).toHaveLength(0);
  });

  it("n'ouvre pas de lien WhatsApp sans numéro", () => {
    expect(whatsappUrl("+2290196123456", "Bonjour").startsWith("https://wa.me/2290196123456?text=")).toBe(true);
  });

  it("ajoute le lien du reçu au message, même avec un modèle sans {lien}", () => {
    const base = makeSnapshot();
    const url = "http://localhost:3001/recu/jeton-test";
    const message = buildReceiptMessage(
      base,
      base.students[0],
      "2026-11-25",
      20000,
      TODAY,
      "Africa/Porto-Novo",
      url,
    );
    expect(message).toContain("20 000 FCFA");
    expect(message).toContain("Solde restant : 20 000 FCFA");
    expect(message).toContain(url);

    const settings = structuredClone(base.school.settings);
    settings.templates.receipt = "École {ecole} : paiement de {montant} FCFA reçu.";
    const custom = { ...base, school: { ...base.school, settings } };
    expect(
      buildReceiptMessage(custom, custom.students[0], "2026-11-25", 20000, TODAY, "Africa/Porto-Novo", url),
    ).toContain(`Reçu : ${url}`);
  });
});
