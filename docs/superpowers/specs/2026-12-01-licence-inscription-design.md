# Design — Licence 100 000 FCFA, inscription libre et essai de 30 jours

Date : 2026-12-01
Statut : design validé par l'utilisateur (approche A).

## 1. Contexte

L'application est un SaaS multi-écoles pour les écoles privées du Bénin. Jusqu'ici :

- les comptes sont créés par l'administrateur plateforme (`createSchool`) ou par un directeur (`createStaff`) ;
- la facturation V2.1 est un forfait annuel **par élève** (500 FCFA/élève/an, tranches de 50) ;
- les statuts d'abonnement sont `trial`, `active`, `to_renew`, `past_due`, `suspended` ;
- les envois WhatsApp sont déjà encadrés (consentement, plafonds, idempotence, journalisation).

Le nouveau modèle demandé remplace le forfait par élève :

- **licence unique de 100 000 FCFA** (paiement une fois) ;
- **maintenance de 30 000 FCFA/an à partir de la deuxième année** ;
- **30 jours d'essai gratuit**, démarrant **à la confirmation de l'adresse e-mail**, sans aucune relance WhatsApp ;
- après l'essai, passage en **lecture seule** tant que la licence n'est pas payée ;
- conservation des données **60 jours** après la fin de l'essai, puis suppression définitive.

## 2. Décisions structurantes

1. **Approche A — extension additive.** On conserve les tables et le code existants (statuts, factures, checkout, webhook, audit, suppression). On ajoute `price_plans`, `email_log`, des colonnes sur `schools`, `subscriptions` et `subscription_invoices`. Aucune donnée existante n'est supprimée ni migrée automatiquement.
2. **Statuts de base inchangés.** La fonction pure demandée `droitsParStatut` utilise les valeurs françaises (`essai`, `actif`, `grace`, `lecture_seule`) et projette l'enum DB (`trial`, `active`/`to_renew`, `past_due`, `suspended`).
3. **Confirmation gérée par Supabase Auth**, SMTP Brevo configuré dans le tableau de bord (hôte `smtp-relay.brevo.com`, port 587, identifiant et clé SMTP Brevo). Aucune clé dans le code.
4. **E-mails applicatifs** (bienvenue, rappels d'essai, avertissements de suppression) envoyés côté serveur par une interface `EmailProvider` : adaptateur `mock` (console) par défaut, adaptateur HTTP Brevo si `BREVO_API_KEY` est présent.
5. **Pas de connexion automatique** après confirmation : l'utilisateur se connecte avec son mot de passe.
6. **Purge désactivée par défaut** (`PURGE_AUTOMATIQUE=false`), script séparé avec `--dry-run`.
7. **Aucun e-mail ne contient de donnée d'élève** (nom, classe, montant, téléphone).
8. Le forfait par élève n'est plus proposé ni facturé. Les factures historiques restent lisibles et figées ; `priceForStudents` reste utilisé uniquement pour l'affichage des anciennes factures.

## 3. Modèle de données (migration `0008_licence.sql`)

### 3.1 `price_plans`

| Colonne | Type | Rôle |
|---|---|---|
| `id` | uuid | clé |
| `code` | text | `licence` |
| `version` | integer | version croissante |
| `licence_xof` | integer | 100 000 |
| `maintenance_xof` | integer | 30 000 |
| `maintenance_period_months` | integer | 12 |
| `effective_from` | date | début d'application |
| `retired_at` | timestamptz | fin d'application (nullable) |

Contrainte `unique (code, version)`. Graine : version 1 (100 000 / 30 000 / 12). Le prix est **figé sur la facture** ; une nouvelle version ne modifie pas les factures existantes.

### 3.2 `schools`

Nouvelles colonnes :

- `whatsapp_phone_e164 text` — unique (index partiel `where whatsapp_phone_e164 is not null`) ;
- `director_name text` ;
- `licence_paid_at timestamptz` ;
- `maintenance_due_at date` ;
- `deletion_marked_at date`.

### 3.3 `subscriptions`

- `plan_id uuid references price_plans(id)` ;
- `plan_version integer`.

### 3.4 `subscription_invoices`

- `invoice_kind text not null default 'annual'` avec `check (invoice_kind in ('annual','licence','maintenance'))` ;
- `plan_id uuid references price_plans(id)`.

L'unicité existante par école et année est conservée. Pour la licence, la clé d'idempotence est le couple (`school_id`, `invoice_kind`, `plan_id`) avec index unique partiel sur les factures non annulées.

### 3.5 `email_log`

| Colonne | Type |
|---|---|
| `id` | uuid |
| `school_id` | uuid references schools |
| `type` | text (`welcome`, `trial_reminder_7`, `trial_reminder_1`, `trial_ended`, `deletion_warning_30`, `deletion_warning_7`) |
| `status` | text (`pending`, `sent`, `failed`) |
| `provider_message_id` | text |
| `sent_at` | timestamptz |
| `created_at` | timestamptz |

`unique (school_id, type)` : un e-mail n'est jamais envoyé deux fois à la même école.

### 3.6 Unicité e-mail

Index unique `profiles (lower(email)) where email <> ''`. Une école par adresse e-mail. Un doublon est refusé côté serveur avec un message générique (pas d'énumération).

### 3.7 Démarrage de l'essai

Trigger sur `auth.users` : lorsque `email_confirmed_at` passe de NULL à une date et que le profil existe, `schools.trial_ends_at = date(email_confirmed_at) + DUREE_ESSAI_JOURS` (30) si la valeur est encore NULL. L'essai ne démarre donc jamais à la création du compte.

### 3.8 Fonction `register_school_account`

Fonction SQL atomique (SECURITY DEFINER, réservée au service_role) :

```
register_school_account(user_id uuid, school_name text, city text, director_name text, whatsapp text)
```

- vérifie l'unicité du numéro WhatsApp ;
- crée l'école avec `subscription_status = 'trial'`, `trial_ends_at = NULL` ;
- crée le profil `director` rattaché à l'école ;
- journalise la création dans `audit_log` ;
- renvoie `school_id`.

En cas d'erreur, l'utilisateur Auth créé est supprimé par le serveur.

### 3.9 Outbox en essai

Trigger `before insert` sur `outbox_messages` : si l'école est `trial` ou `suspended`, l'insertion est refusée. Le serveur refuse également l'insertion (double barrière).

### 3.10 Export et suppression

`export_school_data` et `delete_school_data` incluent `email_log`. `price_plans` est global et n'est pas supprimé avec une école.

## 4. Règles métier pures

### 4.1 `droitsParStatut`

| Statut | Paiements | Élèves | Relances | Lecture seule | Consultation | Export |
|---|---|---|---|---|---|---|
| `essai` | oui | oui | **non** | non | oui | oui |
| `actif` | oui | oui | oui | non | oui | oui |
| `grace` | oui | oui | oui | non | oui | oui |
| `lecture_seule` | non | non | non | oui | oui | oui |

Projection DB : `trial → essai`, `active`/`to_renew → actif`, `past_due → grace`, `suspended → lecture_seule`.

### 4.2 Essai

- `trialEndsAt = date(confirmation) + 30 jours` (date civile, `Africa/Porto-Novo`).
- Tant que `trialEndsAt` est NULL, l'école est en attente de confirmation : aucune connexion applicative (Supabase refuse l'utilisateur non confirmé), aucun e-mail d'essai.
- Pendant l'essai : tout est autorisé sauf les relances WhatsApp (envoi automatique, lot, lien `wa.me`, outbox).
- Fin d'essai (jour 0) : statut `suspended` (lecture seule) + e-mail de fin d'essai.
- Jour 30 : e-mail « suppression dans 30 jours ».
- Jour 46 : `deletion_marked_at = today` (marquage, aucune suppression).
- Jour 53 : e-mail « suppression dans 7 jours ».
- Jour 60 : éligible à la suppression si `PURGE_AUTOMATIQUE=true` et licence jamais payée.
- Paiement de la licence à tout moment avant le jour 60 : `licence_paid_at` renseigné, `maintenance_due_at = +12 mois`, statut `active`, `deletion_marked_at = NULL`.

### 4.3 Facturation

- Première facture : `licence` 100 000 FCFA.
- À partir de la deuxième année : `maintenance` 30 000 FCFA/an.
- Une facture impayée à échéance → `to_renew`, puis `past_due` (grâce), puis `suspended` (lecture seule). La grâce existante est conservée.
- Aucun supplément par élève.

## 5. Inscription et confirmation

### 5.1 Page `/inscription`

Champs : nom de l'école, ville, nom et prénom du directeur, numéro WhatsApp (format béninois), e-mail, mot de passe (≥ 8), case obligatoire d'acceptation des conditions et de la politique de confidentialité. Champ piège `website` invisible (honeypot).

### 5.2 Server Action `registerSchoolAction`

1. Validation zod (e-mail, mot de passe, numéro béninois normalisé, case cochée).
2. Limitation de débit par IP et par e-mail haché (1/min, 5/h).
3. Honeypot rempli → refus générique.
4. Doublon e-mail → message générique (ne révèle pas l'existence).
5. Doublon WhatsApp → message clair : « Ce numéro WhatsApp est déjà utilisé par une autre école. »
6. Création Supabase Auth (`email_confirm: false`).
7. RPC `register_school_account` (école + profil directeur).
8. Envoi de l'e-mail de confirmation par Supabase (`auth.resend`, SMTP Brevo).
9. Journalisation (création de compte, sans mot de passe ni numéro en clair).

En mode démo, l'inscription est refusée avec un message explicite : elle nécessite Supabase.

### 5.3 Pages

- `/inscription/verifiez-votre-email` : message + bouton « Renvoyer l'e-mail » (1/min, 5/h), réponse toujours neutre.
- `/auth/confirmation` : gère `error_code`, `error_description` et le succès ; messages « lien expiré », « lien déjà utilisé », « adresse confirmée » ; lien pour redemander un e-mail.
- `/conditions-utilisation` et `/politique-confidentialite` : pages simples, mention des 60 jours.

## 6. E-mails

Interface `EmailProvider` :

```ts
send({ to, subject, html, text, type }): Promise<{ ok: true; messageId: string } | { ok: false; error: string }>
```

- `mock` : écrit dans la console (type et sujet uniquement), utilisé en développement et en test.
- `brevo` : appel HTTP `POST https://api.brevo.com/v3/smtp/email` avec `BREVO_API_KEY` (en-tête `api-key`) et `EMAIL_FROM`. Aucune dépendance ajoutée.

Types : `welcome`, `trial_reminder_7`, `trial_reminder_1`, `trial_ended`, `deletion_warning_30`, `deletion_warning_7`. Chaque message a un HTML simple (couleur `#087AB7`) et une version texte. Aucune donnée d'élève.

Idempotence : insertion `pending` dans `email_log` (unique école + type) → envoi → mise à jour `sent` + identifiant Brevo. En cas d'échec, la ligne est supprimée pour permettre une nouvelle tentative.

## 7. Traitement planifié

Le cron quotidien existant (`/api/cron/daily`) ajoute `runTrialLifecycle` :

- calcule le statut et les jalons ;
- passe en lecture seule à la fin de l'essai ;
- marque `deletion_marked_at` au jour 46 ;
- envoie les e-mails dus, de façon idempotente ;
- ignore les écoles ayant payé.

La suppression réelle reste hors du cron, dans `scripts/purge-schools.mjs` (`--dry-run` par défaut, `--apply` exige `PURGE_AUTOMATIQUE=true`).

## 8. Interface

- Accueil : CTA principal « Essai gratuit de 30 jours » → `/inscription` ; « Se connecter » secondaire ; texte « Pas encore de compte ? Créez celui de votre école en quelques minutes. »
- Section Tarifs : deux cartes (licence 100 000 FCFA, maintenance 30 000 FCFA/an à partir de la 2e année) + phrase sur l'essai et les relances.
- Connexion : liens « Créer le compte de mon école » et « Mot de passe oublié ? ».
- Relances : page visible mais verrouillée en essai/lecture seule, message exact « Les relances WhatsApp sont disponibles après la souscription. », boutons désactivés, lien vers `/abonnement`.
- Abonnement : cartes licence/maintenance, statut, échéances, factures.

## 9. Sécurité et conformité

- Aucun secret dans le code ni dans les commits.
- Journalisation des créations de compte, confirmations et changements de statut (avant/après), sans données sensibles.
- RLS conservée ; les nouvelles tables sont protégées. Un test de non-fuite inter-écoles est fourni sous forme de script opt-in (`scripts/test-rls.mjs`) car Vitest n'a pas de base.
- Les données des mineurs ne sont jamais exposées publiquement ni incluses dans les e-mails d'inscription, d'essai ou de suppression.

## 10. Alternatives écartées

- **B — domaine licence séparé** : duplication du paiement, du webhook et de l'audit, deux sources de vérité.
- **C — remplacement complet** : réécriture de tous les écrans et tests, risque élevé, perte de l'historique.
- **Lien de confirmation généré côté serveur** : plus de code, plus de secrets, alors que Supabase Auth + SMTP Brevo couvre le besoin.
- **Connexion automatique après confirmation** : jeton stocké côté client, surface d'attaque inutile.

## 11. Vérification

Tests Vitest ajoutés : `droitsParStatut`, validation d'inscription (e-mail, WhatsApp béninois, honeypot, doublons), fin d'essai calculée sur la confirmation, idempotence des e-mails, refus d'outbox en essai, sélection de purge (dry-run, exclusion des écoles payées, paiement au jour 50).

Puis `npm run lint && npm run typecheck && npm test && npm run build`.
