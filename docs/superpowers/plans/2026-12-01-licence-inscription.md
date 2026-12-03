# Plan d'implémentation — Licence 100 000 FCFA, inscription libre et essai de 30 jours

> Spec : `docs/superpowers/specs/2026-12-01-licence-inscription-design.md`
> Approche A validée. Chaque jalon se termine par `lint + typecheck + test + build` et un commit.

**Goal :** remplacer le forfait par élève par une licence unique de 100 000 FCFA + maintenance de 30 000 FCFA/an, ouvrir l'inscription libre avec confirmation d'e-mail Brevo, et appliquer 30 jours d'essai sans relances WhatsApp puis une lecture seule avant suppression à 60 jours.

**Architecture :** extension additive du schéma et du code V2.1 existants. Les règles métier sont des fonctions pures dans `src/lib/v2/` ; les écritures passent par les Server Actions existantes ou un nouveau module d'inscription ; le cron quotidien ajoute un cycle d'essai idempotent ; la purge reste un script séparé désactivé par défaut.

**Tech :** Next.js 15 App Router, TypeScript, Tailwind, Supabase Postgres/Auth/RLS, zod, Vitest, API HTTP Brevo (sans dépendance).

## Contraintes globales

- Interface 100 % française, FCFA entiers, fuseau `Africa/Porto-Novo`.
- Code, types et tables en anglais ; textes visibles en français.
- Aucune nouvelle dépendance.
- Aucune modification de la logique des frais de scolarité ni du branding.
- Aucun secret, numéro ou corps de message dans les journaux (`src/lib/logger.ts`).
- Les factures existantes ne sont ni supprimées ni recalculées.
- La purge est désactivée par défaut et n'écrit rien en `--dry-run`.

---

## Jalon 1 — Domaine pur et types

- [x] `src/lib/v2/status-rights.ts` : `droitsParStatut`, projection DB → statut français.
- [x] `src/lib/v2/licence.ts` : constantes (100 000 / 30 000 / 12 mois / 30 j / 60 j / jalons 30-46-53), `addDays`, `trialEndsAtFromConfirmation`, `maintenanceDueAt`, `daysBetween`, `licenceMilestones`.
- [x] `src/lib/v2/signup.ts` : schéma zod (école, ville, directeur, WhatsApp béninois, e-mail, mot de passe ≥ 8, case CGU), honeypot, messages (doublon e-mail générique, doublon WhatsApp clair).
- [x] `src/lib/v2/trial-emails.ts` : `dueTrialEmails` (pur, idempotent via liste des types déjà envoyés).
- [x] `src/lib/v2/purge.ts` : `selectPurgeCandidates` (licence jamais payée, essai terminé depuis ≥ 60 j, pas `active`/`grace`).
- [x] `src/lib/v2/types.ts` : `PricePlan`, `EmailLogEntry`, `LicenceInvoiceKind`, extension `AnnualInvoice`, `V2Snapshot`, `V2Repository`.
- [x] Tests : `tests/status-rights.test.ts`, `tests/licence.test.ts`, `tests/signup.test.ts`, `tests/trial-emails.test.ts`, `tests/purge.test.ts`.

## Jalon 2 — Migration et documentation

- [x] `supabase/migrations/0008_licence.sql` : `price_plans` + graine, colonnes `schools`, `subscriptions`, `subscription_invoices`, `email_log`, index d'unicité e-mail et WhatsApp, trigger de confirmation, RPC `register_school_account`, trigger outbox, RLS, grants, export/suppression.
- [x] `docs/email.md` : configuration Supabase SMTP Brevo, variables, URL de redirection, modèles.
- [x] `.env.example` : `BREVO_API_KEY=`, `EMAIL_FROM=`, `APP_URL=`, `DUREE_ESSAI_JOURS=30`, `DONNEES_CONSERVEES_JOURS_APRES_ESSAI=60`, `PURGE_AUTOMATIQUE=false`.
- [x] `tests/v2-2-migration.test.ts` : assertions de texte SQL sur les nouvelles tables/contraintes.

## Jalon 3 — Dépôts (local + Supabase)

- [x] `src/lib/repository/database.ts` : `emailLog`, `pricePlans` optionnels.
- [x] `src/lib/v2/repository.ts` :
  - lecture/écriture `price_plans`, `email_log` ;
  - `setLicencePaid`, `setSchoolDeletionMarkedAt`, `setSchoolTrialEndsAt` ;
  - `insertOutbox` refuse une école `trial`/`suspended` (local et Supabase) ;
  - mappers `invoice_kind`, `plan_id`, colonnes école.
- [x] `src/lib/repository/supabase.ts` : `schoolRow` lit les nouvelles colonnes.
- [x] Tests : `tests/v2-repository.test.ts` complété (outbox refusée en essai).

## Jalon 4 — E-mails

- [x] `src/lib/v2/email-templates.ts` : HTML + texte pour les six types, couleur `#087AB7`, aucune donnée d'élève.
- [x] `src/lib/v2/email-provider.ts` : interface + mock + Brevo HTTP.
- [x] `src/lib/server/email.ts` : `sendTrialEmail` (claim `email_log`, envoi, marquage, libération en cas d'échec).
- [x] Tests : `tests/email-templates.test.ts` (texte présent, pas de donnée élève, échappement HTML).

## Jalon 5 — Inscription et confirmation

- [x] `src/lib/server/registration.ts` : `registerSchoolAction`, `resendConfirmationAction` (zod, rate limit IP + e-mail haché, honeypot, Supabase admin, RPC, audit, messages neutres).
- [x] `src/app/inscription/page.tsx` + `src/components/SignupForm.tsx`.
- [x] `src/app/inscription/verifiez-votre-email/page.tsx` + bouton de renvoi.
- [x] `src/app/auth/confirmation/page.tsx`.
- [x] `src/app/conditions-utilisation/page.tsx`, `src/app/politique-confidentialite/page.tsx`.
- [x] `src/app/connexion/page.tsx` : liens inscription + mot de passe oublié.
- [x] Tests : validation et messages dans `tests/signup.test.ts`.

## Jalon 6 — Droits et facturation licence

- [x] `src/lib/server/actions.ts` : `droitsParStatut` appliqué aux paiements, élèves, import, relances (essai et lecture seule).
- [x] `src/lib/v2/sending-policy.ts` : refus en essai (`reminders_not_in_trial`).
- [x] `src/lib/v2/scheduler.ts` : ignore les écoles sans droit d'envoi, sans erreur.
- [x] `src/lib/v2/payment.ts` : `confirmPaidInvoice` renseigne `licence_paid_at`, `maintenance_due_at`, annule le marquage.
- [x] `src/lib/server/v2-actions.ts` : `startCheckout` facture la licence (ou la maintenance), `generateInvoice` idem, `setPricePlan` remplace le réglage par effectif.
- [x] `src/app/abonnement/page.tsx` : cartes licence/maintenance, statut, échéances, factures.
- [x] `src/app/admin/abonnements/page.tsx` : plan courant + création de version.
- [x] Tests : `tests/v2-1-actions.test.ts` adapté au flux licence.

## Jalon 7 — Interface publique et relances

- [x] `src/components/LandingPage.tsx` : CTA « Essai gratuit de 30 jours », deux cartes tarifaires, textes demandés, suppression du calculateur.
- [x] `src/app/simulateur/page.tsx` : redirection vers `/` (le forfait par élève n'est plus proposé).
- [x] `src/app/rappels/page.tsx` : verrou essai/lecture seule, message exact, lien Abonnement.
- [x] `src/app/page.tsx` : accueil public inchangé (branding conservé).

## Jalon 8 — Cycle d'essai, purge et vérification

- [x] `src/lib/server/trial-lifecycle.ts` : lecture seule au jour 0, marquage au jour 46, e-mails dus.
- [x] `src/app/api/cron/daily/route.ts` : appelle `runTrialLifecycle`.
- [x] `scripts/purge-schools.mjs` : `--dry-run` par défaut, `--apply` si `PURGE_AUTOMATIQUE=true`, exclusion des écoles payées, `delete_school_data`, suppression Auth, audit.
- [x] Tests : `tests/trial-lifecycle.test.ts`, `tests/purge.test.ts`.
- [x] Documentation : `PLAN-V2-1.md`, `README.md`, `RUNBOOK.md`, `DECISIONS.md`.
- [x] `npm run lint && npm run typecheck && npm test && npm run build`.
