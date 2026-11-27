# Suivi des frais de scolarité — V1 + V2

Application web légère pour les écoles privées du Bénin : élèves, paiements, soldes, retards, rappels WhatsApp et suivi de leur livraison. Interface 100 % française, montants entiers en FCFA (`10 000 FCFA`), fuseau `Africa/Porto-Novo`.

La V1 fonctionne **immédiatement en mode démo local**, sans compte ni clé Supabase. La V2 ajoute l'envoi automatique, le consentement, les coûts, les plafonds et les abonnements ; elle reste **désactivée par défaut** et utilise des adaptateurs `mock` tant que les prestataires ne sont pas configurés. La version connectée utilise Supabase (PostgreSQL + Auth + RLS).

## 1. Prérequis

- Node.js 20+ et npm (testé avec Node 24).
- Pour la production uniquement : un projet Supabase (offre gratuite suffit) et, pour l'envoi automatique, un projet Vercel (cron Hobby gratuit).

## 2. Installation et démarrage en démo

```bash
cd suivi-frais-scolarite
npm install
npm run seed:demo
npm run dev
```

Ouvrez `http://localhost:3000`. Le script `seed:demo` :

- crée `data/demo-store.json` (école fictive, 3 classes, 40 élèves, paiements variés) ;
- écrit `NEXT_PUBLIC_DEMO_MODE=1` dans `.env.local` ;
- active le bandeau « DÉMO : données fictives » et désactive l'ouverture de WhatsApp.

Identifiants pré-remplis sur l'écran de connexion : `directeur@demo.local` / `demo1234`. Un compte `secretaire@demo.local` / `demo1234` existe aussi pour tester les restrictions de rôle.

Pour réinitialiser la démo : `npm run seed:demo` (écrase le fichier local).

> Le stockage de démo est un fichier JSON local. Il n'est pas adapté à un hébergement serverless (Vercel) : utilisez Supabase en production.

## 3. Configuration Supabase (production)

1. Créez un projet Supabase.
2. Dans **SQL Editor**, exécutez les migrations dans cet ordre :
   - `supabase/migrations/0001_initial.sql`
   - `supabase/migrations/0002_rls.sql`
   - `supabase/migrations/0003_data_functions.sql`
   - `supabase/migrations/0004_v2.sql` (tables V2, RLS, `consume_rate_limit`, export/suppression)
   - `supabase/migrations/0005_retention.sql` (purge quotidienne)
   - `supabase/migrations/0006_grants.sql` (privilèges explicites `authenticated` / `service_role`)
3. Dans **Authentication → Providers → Email**, activez l'authentification par e-mail/mot de passe.
4. Copiez `.env.example` vers `.env.local` et renseignez :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (côté serveur uniquement, pour le cron, les webhooks et l'administration de la plateforme)
   - `NEXT_PUBLIC_DEMO_MODE=0`
5. Créez votre utilisateur directeur dans Supabase Auth, puis ajoutez son profil :

```sql
insert into profiles (id, school_id, full_name, email, role)
select u.id, s.id, 'Directeur', u.email, 'director'
from auth.users u
cross join schools s
where u.email = 'directeur@mon-ecole.bj'
  and s.name = 'Mon école';
```

6. Ajoutez le propriétaire de la plateforme :

```sql
insert into platform_admins (user_id, email)
select id, email from auth.users where email = 'admin@ma-plateforme.bj';
```

7. Lancez `npm run dev` puis connectez-vous. Le directeur configure l'année, les classes, le barème et les réglages ; le secrétariat saisit élèves, paiements et rappels.

Les politiques RLS isolent chaque école par `school_id`. Le secrétariat ne peut ni modifier le barème ni les réglages. Aucune suppression de paiement n'est possible : un paiement est annulé avec motif et tracé dans `audit_log`.

## 4. Parcours recommandé

1. **Années, classes et barème** : créer l'année 2026-2027, les classes, les montants, puis générer 1 à 10 échéances.
2. **Élèves** : créer des fiches ou importer un CSV (modèle téléchargeable depuis l'écran d'import).
3. **Paiements** : bouton « Nouveau paiement », recherche de l'élève, montant, validation ; un reçu WhatsApp est proposé ensuite.
4. **Retards** : liste triée par montant en retard + export CSV.
5. **Rappels du jour** : messages prêts, ouverture du lien `wa.me`, puis confirmation manuelle « Envoyé ». Ce repli V1 fonctionne même lorsque l'envoi automatique est coupé.

## 5. V2 — envoi automatique et suivi

### 5.1 Ce qui est disponible

- `/envois/apercu` : aperçu pur des messages prévus et de la raison d'un blocage ; annulation unitaire ou globale.
- `/messages` : suivi des statuts (planifié, envoyé, échec, annulé), tentatives, erreurs et événements de livraison.
- `/consentements` : historique des accords/retraits et formulaire imprimable. Un parent peut répondre `STOP`, `ARRET` ou `DESABONNER`.
- `/admin/couts` : interrupteur général, consommation par école, alertes 80 %/100 %, coût estimé et export CSV (administrateur plateforme).
- `/abonnement` : période d'essai, factures, délai de grâce configurable et paiement via la passerelle (mock par défaut).
- `/admin` : administration des écoles, génération de facture, réglage du délai de grâce.

### 5.2 Règles garanties

Aucun envoi sans consentement enregistré, sans modèle approuvé, sans montant dû, hors heures calmes (20 h–7 h) ou si le compte est suspendu. Clé d'idempotence unique `(école, élève, échéance, règle, date civile Porto-Novo)`. Plafonds quotidien et mensuel par école, arrêt automatique à 100 %. Webhooks signés en HMAC-SHA256, rejeu sans effet, limitation de débit sur la connexion et les webhooks. Aucun numéro de téléphone ni corps de message n'est journalisé en clair.

### 5.3 Configuration

Toutes les variables sont documentées dans `.env.example`. Valeurs par défaut : `PRODUCTION_SENDING=false`, `WHATSAPP_ADAPTER=mock`, `PAYMENT_GATEWAY=mock`, `ALLOWED_TEST_NUMBERS=` vide. Aucun envoi réel ni paiement réel n'est possible dans cette configuration.

À compléter avant production : `WHATSAPP_PROVIDER_NAME` (nom du prestataire retenu), `PAYMENT_GATEWAY_NAME` (`FedaPay` ou `KKiaPay`), `PRIX_ABONNEMENT_MENSUEL_XOF`, `TARIF_PAR_MESSAGE_XOF` et `PLAFOND_MESSAGES_PAR_ECOLE_PAR_MOIS`. Tant que ces valeurs sont vides ou à zéro, les adaptateurs restent `mock` et les montants sont affichés comme « non tarifés ». Les modèles transactionnels sont décrits dans `docs/whatsapp-templates.md` ; ils doivent être approuvés par le prestataire avant activation.

Test d'envoi réel : renseignez `PRODUCTION_SENDING=true`, l'adaptateur `http`, les identifiants côté serveur et **uniquement** les numéros de `ALLOWED_TEST_NUMBERS`. Aucun autre numéro ne peut être contacté. Ne jamais utiliser de numéro réel d'élève pendant le développement.

### 5.4 Cron et webhooks

`vercel.json` programme `GET /api/cron/daily` à `0 7 * * *` (8 h à Porto-Novo). La route exige `Authorization: Bearer <CRON_SECRET>` ; elle planifie les messages de toutes les écoles, purge les données expirées puis décharge la file. Le cron Vercel Hobby ne passe qu'une fois par jour : une heure d'envoi personnalisée est traitée au passage suivant (limite documentée).

Routes de webhooks : `/api/webhooks/whatsapp` (livraison), `/api/webhooks/inbound` (STOP/ARRET/DESABONNER), `/api/webhooks/payment` (paiement d'abonnement). Chacune vérifie la signature HMAC-SHA256 avec son secret, est idempotente par identifiant d'événement et est protégée par limitation de débit.

Les procédures d'incident sont dans `RUNBOOK.md` (coupure des envois, prestataire en panne, relance, restauration, export/suppression).

## 6. Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm run start` | Build et serveur de production |
| `npm test` | Tests Vitest (V1 + V2 : idempotence, plafonds, consentement, webhooks, abonnements, circuit complet) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint |
| `npm run seed:demo` | Réinitialise les données de démo locale |
| `npm run export:school -- <id>` | Exporte toutes les données d'une école (démo locale) |
| `npm run delete:school -- <id>` | Supprime toutes les données d'une école (démo locale) |

En production Supabase, les fonctions SQL `export_school_data(uuid)` et `delete_school_data(uuid)` (migrations 0003 et 0004) remplissent le même rôle et sont réservées à `platform_admins`.

## 7. Numéros de téléphone béninois

Depuis le 30 novembre 2024, le plan national compte **10 chiffres** (préfixe `01` ajouté aux anciens numéros à 8 chiffres). En international : `+229 01XXXXXXX`. La normalisation est configurable via `BJ_COUNTRY_CALLING_CODE` et `BJ_NATIONAL_PREFIX`, tolère espaces, tirets, points, `+229` et `00229`, convertit les anciens numéros à 8 chiffres avec une mention, et signale les numéros invalides. La correction manuelle reste toujours possible dans la fiche élève. Les numéros ne sont jamais écrits en clair dans les journaux applicatifs.

## 8. Déploiement et vérifications

- Vercel : importer le dépôt, framework Next.js, ajouter les variables Supabase et V2, déployer. Ne pas activer le mode démo en production.
- Les migrations sont versionnées et peuvent aussi être collées dans l'éditeur SQL Supabase.
- Avant livraison : `npm run lint && npm run typecheck && npm test && npm run build`.
- Aucun service payant n'est nécessaire pour démarrer ; seuls les prestataires WhatsApp/paiement choisis et leur tarif peuvent être payants.

## 9. Limites connues

- V1 : paiement en ligne des frais par les parents, espace parent, application native, inscriptions en ligne, notes, comptabilité avancée, mode hors ligne, invitation par e-mail et renouvellement automatique du token Supabase (reconnexion nécessaire après expiration).
- V2 : le cron quotidien gratuit ne permet pas un envoi à l'heure exacte choisie par l'école ; les relances à +5/+30/+180 minutes ne sont traitées qu'à un passage du cron ou à un déclenchement manuel.
- Le stockage de démo local n'est pas persistant sur une plateforme serverless.
- Les échéances générées remplacent celles de la classe ; les paiements déjà enregistrés restent conservés et imputés aux plus anciennes échéances.
- Aucun message promotionnel ni discussion temps réel : la V2 est strictement transactionnelle.

## 10. Confidentialité

Données minimales : identité de l'élève, classe, contact du parent, consentement WhatsApp et montants. Aucune note, donnée de santé ou information hors périmètre. Les mineurs sont concernés : utilisez l'export/suppression sur simple demande et limitez l'accès aux seuls utilisateurs de l'école. Conservation V2 : 90 jours pour les messages entrants et événements, 24 mois pour les consentements ; purge automatique quotidienne.

## 11. Documents

- `PLAN-V2.md` — plan des 7 jalons et état d'avancement.
- `DECISIONS.md` — décisions architecturales et métier.
- `RUNBOOK.md` — procédures d'exploitation et d'incident.
- `docs/whatsapp-templates.md` — modèles transactionnels soumis au prestataire.
- `AGENTS.md` — conventions de développement.
