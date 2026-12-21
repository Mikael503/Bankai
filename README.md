# Suivi des frais de scolarité — V1 + V2

Application web légère pour les écoles privées du Bénin : élèves, paiements, soldes, retards, rappels WhatsApp et suivi de leur livraison. Interface 100 % française, montants entiers en FCFA (`10 000 FCFA`), fuseau `Africa/Porto-Novo`.

La V1 et la V2 fonctionnent avec Supabase (PostgreSQL + Auth + RLS) ; aucun mode démo local n'est fourni. La V2 ajoute l'envoi automatique, le suivi des désinscriptions, les coûts, les plafonds et les abonnements ; elle reste **désactivée par défaut** et utilise des adaptateurs `mock` tant que les prestataires ne sont pas configurés.

## 1. Prérequis

- Node.js 20+ et npm (testé avec Node 24).
- Pour la production uniquement : un projet Supabase (offre gratuite suffit) et, pour l'envoi automatique, un projet Vercel (cron Hobby gratuit).

## 2. Installation et démarrage

```bash
cd suivi-frais-scolarite
npm install
cp .env.example .env.local
# Renseignez les variables Supabase, puis appliquez les migrations (section 3).
npm run dev
```

Ouvrez `http://localhost:3000` et connectez-vous avec un compte Supabase Auth dont le profil est rattaché à une école. Les migrations créent le schéma ; la section 3 explique comment créer le premier directeur.

> L'application ne démarre pas en mode local : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont nécessaires.

## 3. Configuration Supabase

1. Créez un projet Supabase.
2. Dans **SQL Editor**, exécutez les migrations dans cet ordre :
   - `supabase/migrations/0001_initial.sql`
   - `supabase/migrations/0002_rls.sql`
   - `supabase/migrations/0003_data_functions.sql`
   - `supabase/migrations/0004_v2.sql` (tables V2, RLS, `consume_rate_limit`, export/suppression)
   - `supabase/migrations/0005_retention.sql` (purge quotidienne)
   - `supabase/migrations/0006_grants.sql` (privilèges explicites `authenticated` / `service_role`)
    - `supabase/migrations/0007_v2_1.sql` (abonnement annuel V2.1 : `subscriptions`, exceptions, alertes, factures étendues ; **appliquer seulement après dry-run et feu vert explicite**)
    - `supabase/migrations/0008_licence.sql` (V2.2 : `price_plans`, `email_log`, inscription libre, essai calculé sur la confirmation, blocage outbox essai/lecture seule ; **additive, appliquer après le dry-run et le feu vert explicite**)
    - `supabase/migrations/0009_recus.sql` (V2.3 : reçus de paiement, page publique, trigger outbox ; **additive**)
    - `supabase/migrations/0010_parent_access.sql` (V2.4 : espace parent en lecture seule, table `parent_access`, RLS fermée, export/suppression ; **additive**)
    - `supabase/migrations/0011_whatsapp_no_optin.sql` (relances sans accord préalable : les parents existants non désinscrits passent à `whatsapp_consent = true`, défaut `true` ; un refus STOP ou une désinscription reste bloquant)
4. Dans **Authentication → Providers → Email**, activez l'authentification par e-mail/mot de passe, puis configurez le SMTP Brevo en suivant `docs/email.md` (confirmation d'inscription).
5. Copiez `.env.example` vers `.env.local` et renseignez :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (côté serveur uniquement, pour le cron, les webhooks et l'administration de la plateforme)
6. Créez votre utilisateur directeur dans Supabase Auth, puis ajoutez son profil :

```sql
insert into profiles (id, school_id, full_name, email, role)
select u.id, s.id, 'Directeur', u.email, 'director'
from auth.users u
cross join schools s
where u.email = 'directeur@mon-ecole.bj'
  and s.name = 'Mon école';
```

7. Ajoutez le propriétaire de la plateforme :

```sql
insert into platform_admins (user_id, email)
select id, email from auth.users where email = 'admin@ma-plateforme.bj';
```

8. Lancez `npm run dev` puis connectez-vous. Le directeur configure l'année, les classes, le barème et les réglages ; le secrétariat saisit élèves, paiements et rappels.

Les politiques RLS isolent chaque école par `school_id`. Le secrétariat ne peut ni modifier le barème ni les réglages. Aucune suppression de paiement n'est possible : un paiement est annulé avec motif et tracé dans `audit_log`.

La page d'accueil publique est servie sur `/` : un visiteur non connecté y voit la présentation, le bouton « Essai gratuit de 30 jours » (`/inscription`) et « Se connecter » (`/connexion`). Une fois connecté, `/` affiche le tableau de bord.

## 4. Parcours recommandé

1. **Années, classes et barème** : créer l'année 2026-2027, les classes, les montants, puis générer 1 à 10 échéances.
2. **Élèves** : créer des fiches ou importer un CSV (modèle téléchargeable depuis l'écran d'import).
3. **Paiements** : bouton « Nouveau paiement », recherche de l'élève, montant, validation ; un reçu WhatsApp est proposé ensuite.
4. **Retards** : liste triée par montant en retard + export CSV.
5. **Rappels du jour** : messages prêts, ouverture du lien `wa.me`, puis confirmation manuelle « Envoyé ». Ce repli V1 fonctionne même lorsque l'envoi automatique est coupé.

### 4.1 Navigation et coquille applicative

Une fois connecté, l'application utilise deux menus qui partagent les mêmes définitions (`src/components/navigation.ts`) et les mêmes icônes SVG locales (`src/components/nav-icons.tsx`) :

- **Ordinateur (≥ 768 px)** : menu latéral fixe à gauche (`src/components/AppSidebar.tsx`), en quatre groupes — Pilotage (Accueil, Élèves, Enregistrer un paiement, Retards, Rappels), Communication (Aperçu des envois, Messages, Désinscriptions), Structure (Années et classes, Importer un CSV), Compte (Abonnement, Réglages). L'écran actif est signalé par `aria-current`. Le compte connecté (e-mail, rôle) et la déconnexion occupent le bas du menu.
- **Mobile (< 768 px)** : barre fixe en bas (`src/components/BottomNav.tsx`) avec les cinq écrans du quotidien et une feuille « Plus » pour les sept autres. La déconnexion reste dans l'en-tête du tableau de bord.

Le contenu se centre dans l'espace restant et le pied de page légal demeure atteignable en bas de chaque page. Consultées sans compte, les pages publiques (accueil, connexion, inscription) n'affichent aucun des deux menus ; une fois connecté, les documents légaux conservent le menu pour rester accessibles depuis n'importe quel écran.

Le reçu public `/recu/[token]` est un document destiné au parent : il masque le menu de l'école et le pied de page légal, même si le directeur ouvre le lien depuis son navigateur connecté.

## 5. V2 — envoi automatique et suivi

### 5.1 Ce qui est disponible

- `/envois/apercu` : aperçu pur des messages prévus et de la raison d'un blocage ; annulation unitaire ou globale.
- `/messages` : suivi des statuts (planifié, envoyé, échec, annulé), tentatives, erreurs et événements de livraison.
- `/consentements` : écran « Désinscriptions » (un parent sans accord préalable reçoit les relances dès qu'un numéro valide est enregistré ; il peut être désinscrit via `STOP`, `ARRET`, `DESABONNER` ou par l'école).
- `/admin/couts` : interrupteur général, consommation par école, alertes 80 %/100 %, coût estimé et export CSV (administrateur plateforme).
- `/abonnement` : licence unique, maintenance, échéances, factures et paiement via FedaPay (ou `mock` par défaut).
- `/admin` : administration des écoles, réglage du délai de grâce et accès à la tarification annuelle.

### 5.2 Règles garanties

Aucun envoi aux parents désinscrits, sans modèle approuvé, sans montant dû, hors heures calmes (20 h–7 h) ou si le compte est suspendu. Un numéro valide suffit : aucun accord préalable n'est demandé. Clé d'idempotence unique `(école, élève, échéance, règle, date civile Porto-Novo)`. Plafonds quotidien et mensuel par école, arrêt automatique à 100 %. Webhooks signés en HMAC-SHA256, rejeu sans effet, limitation de débit sur la connexion et les webhooks. Aucun numéro de téléphone ni corps de message n'est journalisé en clair.

### 5.3 Configuration

Toutes les variables sont documentées dans `.env.example`. Valeurs par défaut : `PRODUCTION_SENDING=false`, `WHATSAPP_ADAPTER=mock`, `PAYMENT_GATEWAY=mock`, `ALLOWED_TEST_NUMBERS=` vide. Aucun envoi réel ni paiement réel n'est possible dans cette configuration.

Pour le paiement d'abonnement, `PAYMENT_GATEWAY=fedapay` active FedaPay (`PAYMENT_API_URL`, `PAYMENT_API_KEY`, `PAYMENT_WEBHOOK_SECRET`) ; `http` reste disponible pour une API générique et `mock` reste la valeur par défaut.

À compléter avant production : `TARIF_PAR_MESSAGE_XOF` et `PLAFOND_MESSAGES_PAR_ECOLE_PAR_MOIS`. `PRIX_ABONNEMENT_MENSUEL_XOF` ne concerne plus que l'historique des factures mensuelles V2 : le tarif courant est annuel (voir 5.5). Tant que ces valeurs sont vides ou à zéro, les coûts sont affichés comme « non tarifés ». Les modèles transactionnels sont décrits dans `docs/whatsapp-templates.md` ; ils doivent être approuvés par le prestataire avant activation.

Pour WhatsApp, le prestataire retenu est **Meta Cloud API** : renseignez `WHATSAPP_ADAPTER=meta`, `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_SECRET` (App Secret Meta) et `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. L'adaptateur envoie les modèles approuvés (`rappel_avant_echeance_fr_v1`, `rappel_jour_echeance_fr_v1`, `rappel_retard_fr_v1`, `recu_paiement_fr_v1`) et gère les webhooks Meta (`X-Hub-Signature-256`, vérification `hub.challenge`, statuts et réponses `STOP`).

Test d'envoi réel : renseignez `PRODUCTION_SENDING=true`, l'adaptateur `meta`, les identifiants côté serveur et **uniquement** les numéros de `ALLOWED_TEST_NUMBERS`. Aucun autre numéro ne peut être contacté. Ne jamais utiliser de numéro réel d'élève pendant le développement.

### 5.4 Cron et webhooks

`vercel.json` programme `GET /api/cron/daily` à `0 7 * * *` (8 h à Porto-Novo). La route exige `Authorization: Bearer <CRON_SECRET>` ; elle planifie les messages de toutes les écoles, purge les données expirées puis décharge la file. Le cron Vercel Hobby ne passe qu'une fois par jour : une heure d'envoi personnalisée est traitée au passage suivant (limite documentée).

Routes de webhooks : `/api/webhooks/whatsapp` (livraison), `/api/webhooks/inbound` (STOP/ARRET/DESABONNER), `/api/webhooks/payment` (paiement d'abonnement). Elles vérifient la signature HMAC-SHA256 sur le corps brut avec horodatage et tolérance de 5 minutes : format interne `x-webhook-signature` (`t=...,v1=...`), signature Meta `X-Hub-Signature-256` pour WhatsApp et signature FedaPay `X-FEDAPAY-SIGNATURE` (`t=...,s=...`) pour le paiement. Chaque route est idempotente par identifiant d'événement et protégée par limitation de débit.

Les procédures d'incident sont dans `RUNBOOK.md` (coupure des envois, prestataire en panne, relance, restauration, export/suppression).

### 5.5 V2.1 — forfait annuel

La V2.1 remplace la facturation mensuelle par un **forfait annuel par année scolaire**, tarifé selon l'effectif (500 FCFA par élève et par an par défaut). La grille par défaut est :

| Élèves facturés | Montant annuel |
| --- | --- |
| 0 – 150 | 75 000 FCFA |
| 151 – 200 | 100 000 FCFA |
| 201 – 250 | 125 000 FCFA |
| 251 – 300 | 150 000 FCFA |
| Au-delà | +25 000 FCFA par tranche de 50 élèves |

Le prix est calculé sur la tranche commencée, avec un plancher de 150 élèves. Il est **figé sur la facture** : aucun supplément n'est demandé en cours d'année, même si l'effectif dépasse la tranche facturée de plus de 20 % (une alerte est alors affichée). Le prorata éventuel est arrondi au multiple de 100 FCFA supérieur. Une seule facture non annulée par école et par année scolaire est autorisée : une année déjà soldée ne peut pas faire l'objet d'un second checkout, et sa référence passerelle n'est jamais écrasée.

Statuts : `essai`, `actif`, `à renouveler`, `en retard` (accès complet et envois actifs) et `suspendu` (lecture seule, envois coupés, réactivation immédiate après paiement). Le remboursement peut être demandé sous 30 jours ; le virement reste manuel et tracé dans `audit_log`.

- `/simulateur` : redirige vers `/` (le forfait par élève n'est plus proposé ; l'ancienne adresse reste valide).
- `/admin/abonnements` : tableau « Abonnements par école » (statut, année, effectifs, montant figé, alerte), paramétrage plateforme et exceptions par école avec motif de 10 caractères minimum.
- `/abonnement/recus` : reçu simplifié imprimable, explicitement « document non fiscal ».

Les huit variables V2.1 (valeurs par défaut identiques à la grille ci-dessus) sont documentées dans `.env.example` : `TARIF_PAR_ELEVE_ANNUEL_XOF`, `TAILLE_TRANCHE_ELEVES`, `TRANCHE_MINIMALE_ELEVES`, `SEUIL_CHANGEMENT_TRANCHE_POURCENT`, `DUREE_ESSAI_JOURS`, `DELAI_REMBOURSEMENT_JOURS`, `DELAI_GRACE_JOURS` et `JOURS_AVANT_FIN_POUR_RENOUVELLEMENT`. La migration `0007_v2_1.sql` est additive : la colonne `is_annual` distingue les factures annuelles des factures mensuelles V2 historiques et l'index d'unicité ne couvre que les premières. `node scripts/migrate-v2-1.mjs --dry-run` génère `docs/migration-v2-1.md` sans écrire en base ; le rapport signale les écoles ayant plusieurs factures actives et l'état de la colonne `is_annual`. Après le DDL, le backfill est appelable avec la clé `service_role` (`MIGRATION_V2_1_CONFIRM=APPLIQUER` requis pour `--apply`).

### 5.6 V2.2 — licence unique et inscription libre

La V2.2 remplace le forfait par élève par une **licence unique de 100 000 FCFA**, puis une **maintenance de 30 000 FCFA par an à partir de la 2e année**. Le forfait par élève n'est plus proposé aux nouveaux flux ; les factures historiques restent lisibles telles quelles. Toute modification de prix crée une nouvelle version de `price_plans` (les factures enregistrent `plan_id` et `plan_version`).

- **Inscription libre** : `/inscription` crée l'école, le directeur et le compte Auth (RPC `register_school_account`). Une école par e-mail, un WhatsApp par école. L'essai démarre **à la confirmation de l'e-mail** (`trial_ends_at = confirmation + 30 j`) ; aucune connexion avant confirmation.
- **Confirmation par e-mail** : Supabase Auth envoie le lien de confirmation via le SMTP Brevo configuré dans le dashboard (`docs/email.md`). Les e-mails applicatifs français (bienvenue, J-7, J-1, fin d'essai, J30, J53) passent par `EmailProvider` (mock par défaut) et sont idempotents via `email_log`.
- **Essai** : tout est accessible sauf les relances WhatsApp. La page `/rappels` est verrouillée avec le message « Les relances WhatsApp sont disponibles après la souscription. » et un lien vers l'abonnement ; l'outbox est refusée côté serveur et côté base.
- **Après l'essai** : le compte passe en lecture seule (consultation et export seulement). Le paiement de la licence le repasse en `actif`.
- **Conservation** : fin d'essai J0, e-mail J30, marquage J46, e-mail J53, purge J60. `DONNEES_CONSERVEES_JOURS_APRES_ESSAI=60`, `PURGE_AUTOMATIQUE=false`. Le cron quotidien (`runTrialLifecycle`) ne supprime rien : il marque et prévient. La suppression réelle reste un script séparé (`scripts/purge-schools.mjs`), en `--dry-run` par défaut, qui ne touche jamais une école ayant payé.

Variables V2.2 dans `.env.example` : `BREVO_API_KEY=`, `EMAIL_FROM=`, `APP_URL=`, `DUREE_ESSAI_JOURS=30`, `DONNEES_CONSERVEES_JOURS_APRES_ESSAI=60`, `PURGE_AUTOMATIQUE=false`.

### 5.7 V2.3 — reçus de paiement

Chaque paiement enregistré génère **un reçu** (`REC-AAAA-NNNNN`), accessible par un lien public imprévisible `/recu/[token]` et envoyé automatiquement au parent sur WhatsApp avec le solde restant. Le parent n'a pas de compte : le jeton suffit, la page est en `noindex` et le document porte la mention « document non fiscal ».

- **Un reçu par paiement** : la table `payment_receipts` garantit l'unicité (`payment_id`, `token`, `school_id + number`) ; un paiement déjà enregistré obtient son reçu à la première ouverture ou au premier envoi.
- **Envoi transactionnel** : le reçu part même pendant l'essai, mais un numéro valide, l'absence de désinscription et les plafonds restent vérifiés. En local, la passerelle reste `mock` et l'envoi est simulé puis tracé dans l'outbox (`rule_key = receipt`).
- **Secours manuel** : le formulaire de paiement et la fiche élève proposent « Ouvrir le reçu » et « Envoyer sur WhatsApp » si l'envoi automatique est indisponible.
- **Affichage parent** : la page publique masque le menu de l'école et le pied de page légal, et centre le document sur une colonne lisible ; elle reste accessible sans compte.
- **Impression** : bouton « Imprimer ou enregistrer en PDF » (impression navigateur, aucune bibliothèque PDF ajoutée).
- **Migration** : `supabase/migrations/0009_recus.sql` (table, RLS fermée, trigger outbox adapté, export/suppression). Elle doit être appliquée dans Supabase avant d'utiliser les reçus en production.

Variables concernées : `APP_URL` doit pointer vers l'adresse publique de l'application pour que les liens de reçu fonctionnent hors de la machine locale.

### 5.8 V2.4 — espace parent en lecture seule

Le parent ouvre `/parent` (page `noindex`, absente du plan du site), saisit son numéro et un **code de 8 caractères remis par l'école**, et retrouve les soldes, la prochaine échéance, l'historique des paiements et les liens vers les reçus de ses enfants. Aucun mot de passe, aucun paiement en ligne, aucune modification possible.

- **Côté école** : sur la fiche élève, le bloc « Accès parent » génère, régénère ou révoque un code par contact parent, avec bouton « Copier » et lien WhatsApp pré-rempli. Le code n'est affiché qu'une fois et n'entre jamais dans la file d'envoi automatique. Chaque génération, régénération et révocation est tracée dans `audit_log` sans le code.
- **Stockage** : `parent_access` contient le numéro normalisé, `code_hash` (scrypt + sel), une empreinte HMAC d'unicité, la date de dernière connexion et un verrou. RLS activée et fermée : seul le serveur (service role) y accède.
- **Anti-force brute** : limitation de débit par IP et par numéro, comparaison à temps constant, verrouillage du contact après 5 échecs pendant 15 minutes, message d'erreur unique.
- **Session** : cookie `sf-parent` httpOnly, `sameSite=lax`, `secure` en production, signé HMAC et limité à `/parent`, valable 14 jours. Sans `PARENT_SESSION_SECRET`, la génération et la connexion refusent de s'activer.
- **Isolation** : chaque lecture filtre par école et par numéro ; le cookie d'un parent ne peut pas atteindre un élève d'un autre contact, ni une autre école.
- **Cycle de vie** : le code reste utilisable pendant l'essai et la période de grâce (lecture seule), plus après la purge de l'école qui supprime `parent_access` avec le reste des données.
- **Migration** : `supabase/migrations/0010_parent_access.sql` (table, RLS fermée, export/suppression). L'export exclut `code_hash` et l'empreinte.

Variable à ajouter en production : `PARENT_SESSION_SECRET` (chaîne aléatoire longue, jamais commitée). Vide, l'espace parent est désactivé.

### 5.9 Paiement d'abonnement — FedaPay

L'adaptateur **FedaPay** (`src/lib/v2/gateways/payment.ts`, `PAYMENT_GATEWAY=fedapay`) crée une transaction XOF via `POST /v1/transactions` avec `custom_metadata` (`school_id`, `invoice_id`) et `callback_url` (`APP_URL/abonnement?paid=1`), puis utilise `payment_url` ou demande un jeton de paiement (`POST /v1/transactions/{id}/token`). La référence de transaction est enregistrée sur la facture ; une facture déjà soldée n'est jamais écrasée ni recréditée.

Le webhook `/api/webhooks/payment` vérifie `X-FEDAPAY-SIGNATURE` (HMAC-SHA256 de `${timestamp}.${corps brut}`, tolérance 5 minutes). `transaction.approved` et `transaction.transferred` soldent la facture et activent l'abonnement une seule fois (`provider_event_id = fedapay:<référence>`) ; `transaction.declined` et `transaction.canceled` sont tracés sans changer le statut ; le montant doit correspondre exactement à la facture. Les autres événements sont ignorés avec une réponse 200. Au retour, `/abonnement` n'affiche « Paiement enregistré. » que pour `status=approved` (ou sans `status`) ; `pending`, `declined` ou `canceled` laissent la facture à régler. La recette Sandbox réelle a été validée en production le 21 décembre 2026.

Variables : `PAYMENT_GATEWAY=fedapay`, `PAYMENT_API_URL=https://sandbox-api.fedapay.com/v1` (Sandbox) ou `https://api.fedapay.com/v1` (live), `PAYMENT_API_KEY` (clé secrète `sk_...`, jamais côté client) et `PAYMENT_WEBHOOK_SECRET` (secret `wh_...` du webhook déclaré dans FedaPay, URL `APP_URL/api/webhooks/payment`). Les clés Sandbox et live ne se mélangent pas. Procédure détaillée et recette dans `RUNBOOK.md`.

## 6. Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm run start` | Build et serveur de production |
| `npm test` | Tests Vitest (V1 + V2 + V2.1 + V2.2 : idempotence, plafonds, désinscription, webhooks, grille annuelle, licence, essai, purge, circuit complet) ; rejoue aussi toutes les migrations Supabase sur une base PostgreSQL vierge (PGlite) et vérifie la RLS (directeur, secrétariat, isolation entre écoles) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint CLI (`eslint . --ext .ts,.tsx --max-warnings 0`) |
| `npm run test:e2e` | Tests E2E Playwright (pages publiques, mentions légales, espace parent) et audit d'accessibilité axe ; nécessite `npm run build` et `npx playwright install chromium` (ou `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` vers un Chrome installé) |
| `node scripts/purge-schools.mjs` | Purge des écoles en essai terminé depuis ≥ 60 j (dry-run par défaut ; `--apply` exige `PURGE_AUTOMATIQUE=true`) |
| `select public.export_school_data('<id>')` | Exporte toutes les données d'une école (SQL, `platform_admin`) |
| `select public.delete_school_data('<id>')` | Supprime toutes les données d'une école (SQL, `platform_admin`) |

Les fonctions SQL `export_school_data(uuid)` et `delete_school_data(uuid)` (migrations 0003, 0004, 0009 et 0010) remplissent le rôle d'export/suppression et sont réservées à `platform_admins`.

## 7. Numéros de téléphone béninois

Depuis le 30 novembre 2024, le plan national compte **10 chiffres** (préfixe `01` ajouté aux anciens numéros à 8 chiffres). En international : `+229 01XXXXXXX`. La normalisation est configurable via `BJ_COUNTRY_CALLING_CODE` et `BJ_NATIONAL_PREFIX`, tolère espaces, tirets, points, `+229` et `00229`, convertit les anciens numéros à 8 chiffres avec une mention, et signale les numéros invalides. La correction manuelle reste toujours possible dans la fiche élève. Les numéros ne sont jamais écrits en clair dans les journaux applicatifs.

## 8. Déploiement et vérifications

- Vercel : importer le dépôt, framework Next.js, ajouter les variables Supabase et V2, déployer.
- Les migrations sont versionnées et peuvent aussi être collées dans l'éditeur SQL Supabase. `npm test` rejoue `0001` à `0011` sur une base PostgreSQL vierge simulée par PGlite (`tests/supabase-migrations-rls.test.ts`) et vérifie la RLS.
- Avant livraison : `npm run lint && npm run typecheck && npm test && npm run build`. La CI GitHub Actions (`.github/workflows/ci.yml`) rejoue ces contrôles puis `npm run test:e2e` sur chaque push et pull request.
- Aucun service payant n'est nécessaire pour démarrer ; seuls les prestataires WhatsApp/paiement choisis et leur tarif peuvent être payants.

## 9. Limites connues

- V1 : paiement en ligne des frais par les parents, application native, inscriptions en ligne, notes, comptabilité avancée, mode hors ligne, invitation par e-mail et renouvellement automatique du token Supabase (reconnexion nécessaire après expiration). L'espace parent (V2.4) est en lecture seule : consultation des soldes, échéances, paiements et reçus uniquement, sans paiement en ligne.
- V2 : le cron quotidien gratuit ne permet pas un envoi à l'heure exacte choisie par l'école ; les relances à +5/+30/+180 minutes ne sont traitées qu'à un passage du cron ou à un déclenchement manuel.
- Les échéances générées remplacent celles de la classe ; les paiements déjà enregistrés restent conservés et imputés aux plus anciennes échéances.
- Aucun message promotionnel ni discussion temps réel : la V2 est strictement transactionnelle.

## 10. Confidentialité

Données minimales : identité de l'élève, classe, contact du parent, état de désinscription WhatsApp et montants. Aucune note, donnée de santé ou information hors périmètre. Les mineurs sont concernés : utilisez l'export/suppression sur simple demande et limitez l'accès aux seuls utilisateurs de l'école. Conservation V2 : 90 jours pour les messages entrants et événements, 24 mois pour les événements de désinscription ; purge automatique quotidienne. Pour une école qui ne souscrit pas après l'essai, les données sont conservées 60 jours après la fin de l'essai, puis supprimées (marquage au jour 46, e-mail au jour 53, purge au jour 60) ; une école ayant payé n'est jamais purgée.

### 10.1 Documents légaux

Cinq pages publiques sont reliées par `LegalFooter` (`src/components/legal/LegalFooter.tsx`) sur tous les écrans, y compris pour un utilisateur connecté, à l'exception du reçu public destiné au parent :

- `/mentions-legales` — éditeur, responsable de la publication, hébergeurs, propriété intellectuelle, droit applicable.
- `/conditions-generales-de-vente` — objet, essai, prix, paiement, remboursement sous 30 jours, défaut de paiement, responsabilité, résiliation.
- `/conditions-utilisation` — comptes, rôles, usage interdit, données des élèves, relances WhatsApp, reçus publics, suspension.
- `/politique-confidentialite` — responsable de traitement, données, finalités et bases légales, sous-traitants, transferts, durées, cookies, droits.
- `/contact` — coordonnées, sujets, renvois vers les documents.

Les informations d'identification, les sous-traitants et les durées de conservation sont centralisés dans `src/lib/legal.ts`. Les valeurs entre crochets (`[À COMPLÉTER …]`) encore présentes doivent être remplacées avant toute mise en ligne : IFU et RCCM. L'adresse (Agla, rue de la Pharmacie Archange, Cotonou) et la région Supabase (Central EU / Francfort, `eu-central-1`) sont déjà renseignées. `tests/legal.test.ts` vérifie que les prix et délais publiés correspondent à `LICENCE_DEFAULTS` et `ANNUAL_DEFAULTS`, et que chaque lien du pied de page existe.

Le service n'utilise aucun traceur non essentiel : seuls deux cookies de session `httpOnly` sont déposés, donc aucun bandeau de consentement n'est affiché. `robots.txt`, `sitemap.xml` et `/llms.txt` exposent les pages publiques et excluent les espaces de gestion ; la page d'accueil publie un JSON-LD `Organization` + `SoftwareApplication`.

## 11. Documents

- `AUDIT.md` — audit complet : ce qui fonctionne, ce qui casse, vérifications et actions à mener. Les constats historiques non revérifiés sont datés ; les prestataires configurés depuis (Meta WhatsApp, Brevo, FedaPay Sandbox) sont détaillés dans `RUNBOOK.md` et `DECISIONS.md`.
- `PLAN.md` — plan des jalons V1, conformité légale (jalon 9), navigation (jalon 10) et espace parent (jalon 11).
- `PLAN-V2.md` — plan des 7 jalons V2 et état d'avancement.
- `PLAN-V2-1.md` — plan et livraison des 7 jalons de l'abonnement annuel.
- `docs/superpowers/specs/2026-12-01-licence-inscription-design.md` — conception de la licence unique et de l'inscription libre.
- `docs/superpowers/plans/2026-12-01-licence-inscription.md` — plan par jalons de la V2.2.
- `docs/email.md` — configuration Brevo/Supabase et e-mails applicatifs.
- `DECISIONS.md` — décisions architecturales et métier.
- `RUNBOOK.md` — procédures d'exploitation et d'incident.
- `docs/whatsapp-templates.md` — modèles transactionnels soumis au prestataire.
- `AGENTS.md` — conventions de développement.
