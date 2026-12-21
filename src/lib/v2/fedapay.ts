import { z } from "zod";

/** Événement FedaPay reçu sur le webhook (corps JSON brut). */
export const fedapayEventSchema = z.object({
  name: z.string().min(1),
  object: z.string().optional(),
  object_id: z.union([z.string(), z.number()]).optional(),
  id: z.string().optional(),
  entity: z
    .object({
      id: z.union([z.string(), z.number()]).optional(),
      reference: z.string().optional(),
      amount: z.number().int().nonnegative().optional(),
      status: z.string().optional(),
      custom_metadata: z.unknown().optional(),
    })
    .optional(),
});

export type FedaPayEvent = z.infer<typeof fedapayEventSchema>;

export type FedaPayEventOutcome =
  | { kind: "ignored" }
  | { kind: "invalid" }
  | {
      kind: "succeeded" | "failed";
      providerEventId: string;
      gatewayReference: string;
      schoolId?: string;
      invoiceId?: string;
      amountXof?: number;
    };

const SUCCESS_EVENTS = new Set(["transaction.approved", "transaction.transferred"]);
const FAILURE_EVENTS = new Set(["transaction.declined", "transaction.canceled"]);

/**
 * Classe un événement FedaPay sans effet de bord.
 * L'identifiant d'idempotence d'un succès est porté par la transaction
 * (approved puis transferred ne soldent la facture qu'une seule fois).
 */
export function classifyFedaPayEvent(event: FedaPayEvent): FedaPayEventOutcome {
  const success = SUCCESS_EVENTS.has(event.name);
  const failed = FAILURE_EVENTS.has(event.name);
  if (!success && !failed) return { kind: "ignored" };

  const entity = event.entity;
  if (!entity) return { kind: "invalid" };

  const reference = entity.reference?.trim() ?? "";
  const id =
    typeof entity.id === "number" || (typeof entity.id === "string" && entity.id.trim())
      ? String(entity.id).trim()
      : "";
  const gatewayReference = reference || id;
  if (!gatewayReference) return { kind: "invalid" };

  const metadata =
    entity.custom_metadata &&
    typeof entity.custom_metadata === "object" &&
    !Array.isArray(entity.custom_metadata)
      ? (entity.custom_metadata as Record<string, unknown>)
      : {};
  const schoolId =
    typeof metadata.school_id === "string" && metadata.school_id.trim()
      ? metadata.school_id.trim()
      : undefined;
  const invoiceId =
    typeof metadata.invoice_id === "string" && metadata.invoice_id.trim()
      ? metadata.invoice_id.trim()
      : undefined;
  const amountXof =
    typeof entity.amount === "number" &&
    Number.isInteger(entity.amount) &&
    entity.amount >= 0
      ? entity.amount
      : undefined;

  return {
    kind: success ? "succeeded" : "failed",
    providerEventId: success
      ? `fedapay:${gatewayReference}`
      : `fedapay:${event.name}:${gatewayReference}`,
    gatewayReference,
    schoolId,
    invoiceId,
    amountXof,
  };
}
