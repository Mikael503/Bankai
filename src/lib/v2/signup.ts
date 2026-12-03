import { z } from "zod";
import { normalizeBeninPhone } from "@/lib/domain/phone";

/** Messages volontairement neutres : un e-mail existant ne doit pas être révélé. */
export const SIGNUP_GENERIC_ERROR =
  "Impossible de créer le compte. Vérifiez les informations saisies, ou connectez-vous si vous avez déjà un compte.";
export const SIGNUP_WHATSAPP_DUPLICATE =
  "Ce numéro WhatsApp est déjà utilisé par une autre école.";
export const SIGNUP_DEMO_DISABLED =
  "L'inscription libre nécessite Supabase. Utilisez le compte de démonstration pour visiter l'application.";
export const SIGNUP_RESEND_NOTICE =
  "Si cette adresse correspond à un compte en attente, un nouvel e-mail de confirmation vient d'être envoyé.";

export const BENIN_WHATSAPP_ERROR =
  "Numéro WhatsApp invalide. Utilisez 10 chiffres (ex. 01 96 12 34 56) ou un ancien numéro à 8 chiffres.";

export const signupSchema = z.object({
  schoolName: z
    .string()
    .trim()
    .min(2, "Le nom de l'école est requis.")
    .max(120, "Le nom de l'école est trop long."),
  city: z
    .string()
    .trim()
    .min(2, "La ville est requise.")
    .max(120, "La ville est trop longue."),
  directorName: z
    .string()
    .trim()
    .min(2, "Le nom et prénom du directeur sont requis.")
    .max(120, "Le nom du directeur est trop long."),
  whatsappPhone: z.string().trim().transform((value, ctx) => {
    const normalized = normalizeBeninPhone(value);
    if (!normalized.ok) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: BENIN_WHATSAPP_ERROR });
      return z.NEVER;
    }
    return normalized.e164;
  }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Adresse e-mail invalide.")
    .max(200, "Adresse e-mail trop longue."),
  password: z
    .string()
    .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
    .max(200, "Le mot de passe est trop long."),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter les conditions d'utilisation et la politique de confidentialité." }),
  }),
  /** Champ piège : vide pour un humain, rempli par les robots. */
  website: z.string().optional().default(""),
});

export type SignupInput = z.infer<typeof signupSchema>;

/** Vrai si le champ piège invisible a été rempli. */
export function isHoneypotFilled(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

/** Clé de limitation de débit pour l'e-mail, hachée par l'appelant. */
export function signupEmailRateKey(email: string): string {
  return `signup-email:${email.trim().toLowerCase()}`;
}
