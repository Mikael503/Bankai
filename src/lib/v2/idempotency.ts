import type { ReminderRuleKey } from "@/lib/types";

export interface IdempotencyInput {
  schoolId: string;
  studentId: string;
  installmentId: string;
  ruleKey: ReminderRuleKey | "receipt" | "opt_out";
  date: string;
}

/** Clé lisible et stable, stockée avec une contrainte d'unicité côté base. */
export function makeIdempotencyKey(input: IdempotencyInput): string {
  return [
    input.schoolId,
    input.studentId,
    input.installmentId,
    input.ruleKey,
    input.date,
  ].join("|");
}
