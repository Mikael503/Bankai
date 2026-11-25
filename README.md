# Suivi des frais de scolarité — V1

Application web légère pour les écoles privées du Bénin : élèves, paiements, soldes, retards et préparation des relances WhatsApp. Interface 100 % française, montants en FCFA, fuseau `Africa/Porto-Novo`.

La V1 fonctionne **immédiatement en mode démo local**, sans compte ni clé Supabase. La version connectée utilise Supabase (PostgreSQL + Auth + RLS).

## 1. Prérequis

- Node.js 20+ et npm (testé avec Node 24).
- Pour la production uniquement : un projet Supabase (offre gratuite suffit).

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
3. Dans **Authentication → Providers → Email**, activez l'authentification par e-mail/mot de passe.
4. Copiez `.env.example` vers `.env.local` et renseignez :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (côté serveur uniquement, pour l'administration de la plateforme)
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
5. **Rappels du jour** : messages prêts, ouverture du lien `wa.me`, puis confirmation manuelle « Envoyé ».

## 5. Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm run start` | Build et serveur de production |
| `npm test` | Tests Vitest (argent, échéances, rappels, téléphones, CSV, accès) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint |
| `npm run seed:demo` | Réinitialise les données de démo locale |
| `npm run export:school -- <id>` | Exporte toutes les données d'une école (démo locale) |
| `npm run delete:school -- <id>` | Supprime toutes les données d'une école (démo locale) |

En production Supabase, les fonctions SQL `export_school_data(uuid)` et `delete_school_data(uuid)` (migration 0003) remplissent le même rôle et sont réservées à `platform_admins`.

## 6. Numéros de téléphone béninois

Depuis le 30 novembre 2024, le plan national compte **10 chiffres** (préfixe `01` ajouté aux anciens numéros à 8 chiffres). En international : `+229 01XXXXXXX`. La normalisation est configurable via `BJ_COUNTRY_CALLING_CODE` et `BJ_NATIONAL_PREFIX`, tolère espaces, tirets, points, `+229` et `00229`, convertit les anciens numéros à 8 chiffres avec une mention, et signale les numéros invalides. La correction manuelle reste toujours possible dans la fiche élève. Les numéros ne sont jamais écrits en clair dans les journaux applicatifs.

## 7. Déploiement

- Vercel : importer le dépôt, framework Next.js, ajouter les trois variables Supabase, déployer. Ne pas activer le mode démo en production.
- Les migrations sont versionnées et peuvent aussi être collées dans l'éditeur SQL Supabase.
- Aucun service payant n'est nécessaire en V1.

## 8. Limites connues (reportées en V2)

- Envoi WhatsApp par API / SMS, paiement en ligne, espace parent, application native, inscriptions en ligne, notes, comptabilité avancée, mode hors ligne, facturation automatique des abonnements : hors périmètre V1.
- L'invitation d'un directeur crée le profil applicatif ; le compte Auth doit être créé dans Supabase (pas d'e-mail d'invitation automatique en V1).
- Le renouvellement automatique du token Supabase n'est pas implémenté : reconnexion nécessaire après expiration.
- Le stockage de démo local n'est pas persistant sur une plateforme serverless.
- Les échéances générées remplacent celles de la classe ; les paiements déjà enregistrés restent conservés et imputés aux plus anciennes échéances.

## 9. Confidentialité

Données minimales : identité de l'élève, classe, contact du parent, consentement WhatsApp et montants. Aucune note, donnée de santé ou information hors périmètre. Les mineurs sont concernés : utilisez l'export/suppression sur simple demande et limitez l'accès aux seuls utilisateurs de l'école.
