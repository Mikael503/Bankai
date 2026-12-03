import type { TrialEmailType } from "./types";

const BRAND = "#087AB7";

export interface EmailTemplateInput {
  schoolName: string;
  directorName?: string | null;
  trialEndsAt?: string | null;
  appUrl: string;
  retentionDays?: number;
}

export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function frenchDate(value: string | null | undefined): string {
  if (!value) return "la date prévue";
  const date = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function layout(title: string, paragraphs: string[], ctaLabel: string, ctaUrl: string): string {
  const body = paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1f2937">${paragraph}</p>`,
    )
    .join("");
  return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#f4f7fa;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden">
    <tr><td style="background:${BRAND};padding:24px 28px;color:#ffffff;font-size:20px;font-weight:bold">SchoolHub</td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#111827">${title}</h1>
      ${body}
      <p style="margin:24px 0 0"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">${ctaLabel}</a></p>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#6b7280">Cet e-mail ne contient aucune donnée d'élève. Si vous n'êtes pas à l'origine de cette demande, ignorez-le.</p>
    </td></tr>
  </table>
</body>
</html>`;
}

/** Modèles en français, texte brut systématiquement fourni en plus du HTML. */
export function buildEmailTemplate(
  type: TrialEmailType,
  input: EmailTemplateInput,
): EmailTemplate {
  const school = escapeHtml(input.schoolName);
  const director = input.directorName ? escapeHtml(input.directorName) : "Madame, Monsieur";
  const appUrl = input.appUrl.replace(/\/+$/, "");
  const subscriptionUrl = `${appUrl}/abonnement`;
  const trialDate = frenchDate(input.trialEndsAt);
  const retention = input.retentionDays ?? 60;

  switch (type) {
    case "welcome":
      return {
        subject: "Votre essai gratuit a commencé",
        html: layout(
          "Bienvenue, votre essai gratuit a commencé",
          [
            `${director}, le compte de <strong>${school}</strong> est confirmé.`,
            `Vous disposez de 30 jours d'essai, jusqu'au <strong>${trialDate}</strong>, pour gérer vos classes, vos élèves, vos frais et vos paiements.`,
            "Les relances WhatsApp sont disponibles après la souscription à la licence.",
          ],
          "Ouvrir mon tableau de bord",
          `${appUrl}/`,
        ),
        text: [
          `Bienvenue, ${input.directorName ?? "Madame, Monsieur"}.`,
          `Le compte de ${input.schoolName} est confirmé.`,
          `Votre essai gratuit se termine le ${trialDate}.`,
          "Les relances WhatsApp sont disponibles après la souscription à la licence.",
          `Tableau de bord : ${appUrl}/`,
        ].join("\n\n"),
      };
    case "trial_reminder_7":
      return {
        subject: "Votre essai se termine dans 7 jours",
        html: layout(
          "Votre essai se termine dans 7 jours",
          [
            `${director}, l'essai de <strong>${school}</strong> se termine le <strong>${trialDate}</strong>.`,
            "Après cette date, le compte passe en lecture seule : vous pourrez consulter et exporter vos données, mais plus enregistrer de paiements ni ajouter d'élèves.",
            "La licence unique de 100 000 FCFA active le compte immédiatement, avec les relances WhatsApp.",
          ],
          "Voir mon abonnement",
          subscriptionUrl,
        ),
        text: [
          `L'essai de ${input.schoolName} se termine le ${trialDate}.`,
          "Après cette date, le compte passe en lecture seule.",
          "La licence unique de 100 000 FCFA active le compte immédiatement.",
          `Abonnement : ${subscriptionUrl}`,
        ].join("\n\n"),
      };
    case "trial_reminder_1":
      return {
        subject: "Votre essai se termine demain",
        html: layout(
          "Votre essai se termine demain",
          [
            `${director}, l'essai de <strong>${school}</strong> se termine demain, le <strong>${trialDate}</strong>.`,
            "Pour conserver toutes les fonctionnalités, réglez la licence unique de 100 000 FCFA depuis la page Abonnement.",
          ],
          "Régler la licence",
          subscriptionUrl,
        ),
        text: [
          `L'essai de ${input.schoolName} se termine demain (${trialDate}).`,
          "Réglez la licence unique de 100 000 FCFA pour conserver toutes les fonctionnalités.",
          `Abonnement : ${subscriptionUrl}`,
        ].join("\n\n"),
      };
    case "trial_ended":
      return {
        subject: "Votre essai est terminé : le compte passe en lecture seule",
        html: layout(
          "Votre essai est terminé",
          [
            `${director}, l'essai de <strong>${school}</strong> est terminé depuis le <strong>${trialDate}</strong>.`,
            "Le compte est désormais en lecture seule : vous pouvez consulter et exporter vos données, mais plus enregistrer de paiements, ajouter d'élèves ni envoyer de relances.",
            `Vos données sont conservées ${retention} jours. La licence unique de 100 000 FCFA réactive immédiatement le compte.`,
          ],
          "Activer mon compte",
          subscriptionUrl,
        ),
        text: [
          `L'essai de ${input.schoolName} est terminé depuis le ${trialDate}.`,
          "Le compte est en lecture seule : consultation et export uniquement.",
          `Vos données sont conservées ${retention} jours.`,
          "La licence unique de 100 000 FCFA réactive immédiatement le compte.",
          `Abonnement : ${subscriptionUrl}`,
        ].join("\n\n"),
      };
    case "deletion_warning_30":
      return {
        subject: "Vos données seront supprimées dans 30 jours",
        html: layout(
          "Vos données seront supprimées dans 30 jours",
          [
            `${director}, l'essai de <strong>${school}</strong> est terminé et la licence n'a pas été réglée.`,
            `Conformément à notre politique de conservation, les données de l'école seront supprimées définitivement ${retention} jours après la fin de l'essai, soit dans 30 jours.`,
            "Vous pouvez encore tout récupérer en réglant la licence avant cette date.",
          ],
          "Régler la licence",
          subscriptionUrl,
        ),
        text: [
          `Les données de ${input.schoolName} seront supprimées définitivement dans 30 jours.`,
          "Vous pouvez encore tout récupérer en réglant la licence.",
          `Abonnement : ${subscriptionUrl}`,
        ].join("\n\n"),
      };
    case "deletion_warning_7":
      return {
        subject: "Suppression définitive de vos données dans 7 jours",
        html: layout(
          "Suppression définitive dans 7 jours",
          [
            `${director}, les données de <strong>${school}</strong> seront supprimées définitivement dans 7 jours.`,
            "C'est la dernière possibilité de les conserver : réglez la licence unique de 100 000 FCFA avant l'échéance.",
            "Après la suppression, aucune récupération ne sera possible.",
          ],
          "Sauver mes données",
          subscriptionUrl,
        ),
        text: [
          `Les données de ${input.schoolName} seront supprimées définitivement dans 7 jours.`,
          "Réglez la licence unique de 100 000 FCFA avant l'échéance pour les conserver.",
          "Après la suppression, aucune récupération ne sera possible.",
          `Abonnement : ${subscriptionUrl}`,
        ].join("\n\n"),
      };
    default: {
      const exhaustive: never = type;
      throw new Error(`Type d'e-mail inconnu : ${String(exhaustive)}`);
    }
  }
}
