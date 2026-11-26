import { z } from "zod";
import { normalizeBeninPhone } from "@/lib/domain/phone";
import { validateTemplate } from "@/lib/domain/messages";
import type { DomainAction, GlobalAction } from "@/lib/types";

const id = z.string().uuid("Identifiant invalide.");
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format AAAA-MM-JJ.");
const amountXof = z.number().int("Montant entier attendu.").positive("Le montant doit être positif.").max(1_000_000_000);
const signedAmountXof = z.number().int("Montant entier attendu.").min(-1_000_000_000).max(1_000_000_000).refine((value) => value !== 0, "Le montant ne peut pas être nul.");
const reason = z.string().trim().min(3, "Le motif est obligatoire (au moins 3 caractères).").max(300);
const name = z.string().trim().min(1, "Champ obligatoire.").max(120);

const guardianSchema = z
  .object({
    fullName: name,
    phoneRaw: z.string().trim().max(60),
    whatsappConsent: z.boolean(),
    consentDate: dateOnly.nullable(),
    isPrimary: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (value.whatsappConsent && !value.consentDate) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["consentDate"], message: "Date de consentement requise." });
    }
    if (value.whatsappConsent && value.phoneRaw) {
      const phone = normalizeBeninPhone(value.phoneRaw);
      if (!phone.ok) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ["phoneRaw"], message: phone.error });
      }
    }
  });

const ruleKeySchema = z.enum(["before_due", "due_day", "late"]);

const settingsSchema = z.object({
  reminderRules: z.object({
    daysBefore: z.number().int().min(1).max(30),
    dueDay: z.boolean(),
    repeatEveryDays: z.number().int().min(1).max(30),
    maxLateReminders: z.number().int().min(1).max(10),
  }),
  templates: z
    .object({
      before_due: z.string(),
      due_day: z.string(),
      late: z.string(),
      receipt: z.string(),
    })
    .superRefine((value, context) => {
    for (const [key, template] of Object.entries(value)) {
      const error = validateTemplate(template);
      if (error) context.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: error });
    }
  }),
});

export const domainActionSchema: z.ZodType<DomainAction> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("createAcademicYear"),
    input: z.object({ label: z.string().trim().min(4).max(20), startDate: dateOnly, endDate: dateOnly, isCurrent: z.boolean() }),
  }),
  z.object({ type: z.literal("setCurrentAcademicYear"), academicYearId: id }),
  z.object({ type: z.literal("createClass"), input: z.object({ academicYearId: id, name: name }) }),
  z.object({ type: z.literal("setFeeItem"), input: z.object({ classId: id, label: name, amountXof }) }),
  z.object({
    type: z.literal("createStudent"),
    input: z.object({ firstName: name, lastName: name, classId: id, guardians: z.array(guardianSchema).max(2) }),
  }),
  z.object({
    type: z.literal("updateStudent"),
    studentId: id,
    input: z.object({ firstName: name, lastName: name, classId: id, guardians: z.array(guardianSchema).max(2) }),
  }),
  z.object({ type: z.literal("archiveStudent"), studentId: id }),
  z.object({
    type: z.literal("importStudents"),
    className: name,
    rows: z.array(
      z.object({
        line: z.number().int().positive(),
        lastName: name,
        firstName: name,
        className: name,
        guardianName: name,
        guardianPhone: z.string().trim().min(1),
        error: z.string().optional(),
        duplicateOf: z.number().optional(),
      }),
    ).min(1),
  }),
  z.object({
    type: z.literal("generateInstallments"),
    input: z.object({
      classId: id,
      count: z.number().int().min(1).max(10),
      firstDueDate: dateOnly,
      intervalDays: z.number().int().min(1).max(365),
      label: name,
    }),
  }),
  z.object({ type: z.literal("createAdjustment"), input: z.object({ studentId: id, amountXof: signedAmountXof, reason }) }),
  z.object({
    type: z.literal("recordPayment"),
    input: z.object({
      studentId: id,
      paidAt: dateOnly,
      amountXof,
      method: z.enum(["cash", "mobile_money", "other"]),
      reference: z.string().trim().max(120).nullable(),
    }),
  }),
  z.object({ type: z.literal("reversePayment"), paymentId: id, reason }),
  z.object({
    type: z.literal("createReminder"),
    input: z.object({ studentId: id, installmentId: id, ruleKey: ruleKeySchema, messageText: z.string().trim().min(1).max(2000) }),
  }),
  z.object({ type: z.literal("confirmReminderSent"), reminderId: id }),
  z.object({ type: z.literal("updateSchoolSettings"), input: settingsSchema }),
  z.object({
    type: z.literal("createStaff"),
    input: z.object({ fullName: name, email: z.string().email(), role: z.enum(["director", "secretary"]) }),
  }),
]);

export const globalActionSchema: z.ZodType<GlobalAction> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("createSchool"),
    input: z.object({
      name: name,
      phone: z.string().trim().max(60),
      city: name,
      directorName: name,
      directorEmail: z.string().email(),
      subscriptionStatus: z.enum(["trial", "active", "past_due", "suspended"]),
      trialEndsAt: dateOnly.nullable(),
    }),
  }),
  z.object({
    type: z.literal("setSchoolSubscription"),
    schoolId: id,
    subscriptionStatus: z.enum(["trial", "active", "past_due", "suspended"]),
    trialEndsAt: dateOnly.nullable(),
  }),
  z.object({ type: z.literal("setPlatformAdmin"), userId: id, email: z.string().email() }),
]);

export function parseDomainAction(value: unknown): DomainAction {
  return domainActionSchema.parse(value);
}

export function parseGlobalAction(value: unknown): GlobalAction {
  return globalActionSchema.parse(value);
}

export function firstValidationMessage(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map((issue) => issue.message).join(" ; ");
  }
  return error instanceof Error ? error.message : "Erreur inconnue.";
}
