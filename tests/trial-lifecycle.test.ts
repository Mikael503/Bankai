import { describe, expect, it } from "vitest";
import { runTrialLifecycle } from "@/lib/server/trial-lifecycle";
import type {
  EmailLogEntry,
  TrialEmailType,
  V2Repository,
  V2Snapshot,
  V2SubscriptionStatus,
} from "@/lib/v2/types";
import { makeSnapshot } from "./helpers";

const schoolId = "school-1";

function buildSnapshot(overrides: { trialEndsAt?: string | null; licencePaidAt?: string | null } = {}) {
  const base = makeSnapshot();
  const snapshot = {
    ...base,
    school: {
      ...base.school,
      subscriptionStatus: "trial" as const,
      trialEndsAt: overrides.trialEndsAt ?? "2026-12-31",
      licencePaidAt: overrides.licencePaidAt ?? null,
    },
    profiles: [{
      id: "director-1",
      schoolId,
      fullName: "Awa Dossou",
      email: "direction@ecole.bj",
      role: "director" as const,
    }],
    messagingSettings: {
      schoolId,
      autoEnabled: false,
      sendHour: 8,
      quietHoursStart: 20,
      quietHoursEnd: 7,
      dailyCap: 20,
      monthlyCap: 100,
    },
    templates: [],
    outbox: [],
    messageEvents: [],
    inboundMessages: [],
    consentEvents: [],
    invoices: [],
    gatewayEvents: [],
    platformSettings: { globalSendingEnabled: false, messageRateXof: 0 },
    emailLog: [] as EmailLogEntry[],
  } satisfies V2Snapshot;
  return snapshot;
}

function fakeRepository(snapshot: V2Snapshot): V2Repository {
  return {
    listSchoolIds: async () => [schoolId],
    getV2Snapshot: async () => structuredClone(snapshot),
    setSchoolSubscription: async (
      _id: string,
      status: V2SubscriptionStatus,
      trialEndsAt: string | null,
    ) => {
      snapshot.school.subscriptionStatus = status;
      snapshot.school.trialEndsAt = trialEndsAt;
    },
    setSchoolDeletionMarkedAt: async (_id: string, date: string | null) => {
      snapshot.school.deletionMarkedAt = date;
    },
    claimEmail: async (_id: string, type: TrialEmailType) => {
      if (snapshot.emailLog!.some((entry) => entry.type === type)) return false;
      snapshot.emailLog!.push({
        id: `email-${type}`,
        schoolId,
        type,
        status: "pending",
        providerMessageId: null,
        sentAt: null,
        createdAt: "2026-12-31T00:00:00.000Z",
      });
      return true;
    },
    markEmailSent: async (
      _id: string,
      type: TrialEmailType,
      providerMessageId: string | null,
    ) => {
      const entry = snapshot.emailLog!.find((item) => item.type === type);
      if (entry) {
        entry.status = "sent";
        entry.providerMessageId = providerMessageId;
        entry.sentAt = "2026-12-31T00:00:00.000Z";
      }
    },
    releaseEmailClaim: async (_id: string, type: TrialEmailType) => {
      snapshot.emailLog = snapshot.emailLog!.filter((entry) => entry.type !== type);
    },
    appendAudit: async () => undefined,
  } as unknown as V2Repository;
}

describe("cycle d'essai", () => {
  it("passe en lecture seule à la fin de l'essai et envoie la fin d'essai", async () => {
    const snapshot = buildSnapshot({ trialEndsAt: "2026-12-31" });
    const repository = fakeRepository(snapshot);
    const result = await runTrialLifecycle(repository, new Date("2026-12-31T12:00:00.000Z"));
    expect(result.statusesUpdated).toBe(1);
    expect(snapshot.school.subscriptionStatus).toBe("suspended");
    expect(snapshot.emailLog!.map((entry) => entry.type)).toContain("trial_ended");
  });

  it("n'envoie jamais deux fois le même e-mail", async () => {
    const snapshot = buildSnapshot({ trialEndsAt: "2026-12-31" });
    const repository = fakeRepository(snapshot);
    const now = new Date("2027-01-30T12:00:00.000Z");
    await runTrialLifecycle(repository, now);
    await runTrialLifecycle(repository, now);
    const types = snapshot.emailLog!.map((entry) => entry.type);
    expect(types.filter((type) => type === "deletion_warning_30")).toHaveLength(1);
    expect(types.filter((type) => type === "trial_ended")).toHaveLength(1);
  });

  it("marque l'école au jour 46 sans supprimer", async () => {
    const snapshot = buildSnapshot({ trialEndsAt: "2026-12-31" });
    const repository = fakeRepository(snapshot);
    const result = await runTrialLifecycle(repository, new Date("2027-02-15T12:00:00.000Z"));
    expect(result.markedForDeletion).toBe(1);
    expect(snapshot.school.deletionMarkedAt).toBe("2027-02-15");
  });

  it("ne touche pas une école ayant payé sa licence", async () => {
    const snapshot = buildSnapshot({
      trialEndsAt: "2026-12-31",
      licencePaidAt: "2027-01-05",
    });
    const repository = fakeRepository(snapshot);
    const result = await runTrialLifecycle(repository, new Date("2027-02-15T12:00:00.000Z"));
    expect(result.statusesUpdated).toBe(0);
    expect(result.emailsSent).toBe(0);
    expect(snapshot.emailLog).toHaveLength(0);
  });
});
