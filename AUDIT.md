# Audit du projet — état au 15 décembre 2026

Audit complet de l'application **SchoolHub** (suivi des frais de scolarité pour écoles privées du Bénin) : ce qui est livré et fonctionne, ce qui casse ou reste incomplet, et ce qui doit être fait par un humain avant une mise en ligne réelle.

- Dernier commit audité : `e5ab6af` (branche `main`, 46 commits depuis le premier jalon).
- Base : Next.js 15 (App Router), React 19, Supabase (PostgreSQL + Auth + RLS), Tailwind, Vitest.
- 139 fichiers source `src/**/*.ts(x)`, 44 fichiers de tests, 229 tests.

> **Mise à jour au 17 décembre 2026** (l'audit ci-dessous reste l'instantané du 15 décembre, commit `e5ab6af`) :
> - `86b3a74` — **bug 5.1 corrigé** : la facture de maintenance est désormais rapprochée par période/libellé (`findInvoiceForRequest`), test de régression `tests/v2-2-maintenance-renewal.test.ts` ajouté ; le formulaire annuel historique est retiré de `/admin/abonnements` (5.2) et `tests/legal.test.ts` lit `LICENCE_DEFAULTS`.
> - `c1f3fe9` — identité de l'éditeur complétée : il ne reste que **2 marqueurs** `[À COMPLÉTER]` dans `src/lib/legal.ts` (IFU, RCCM) au lieu de 11. L'adresse (Agla, rue de la Pharmacie Archange, Cotonou) et la région Supabase (Central EU / Francfort, `eu-central-1`) sont renseignées.
> - `c89e250` (branche `espace-parent`, poussée, non fusionnée dans `main`) — **V2.4 espace parent en lecture seule** : migration `0010_parent_access.sql`, `/parent`, bloc « Accès parent » sur la fiche élève, tests `tests/parent-*.test.ts`, parcours navigateur réel 390/1024 px déroulé et données de test supprimées.
> - État vérifié : **51 fichiers de tests, 273/273 tests passés** ; `lint`, `typecheck` et `build` verts sur la branche.
> - **Qualité et CI (5.6) terminées** : `lint` passe à l'ESLint CLI (`--max-warnings 0`), E2E Playwright (`npm run test:e2e`, 10 tests) et audit axe WCAG A/AA sur les pages publiques (contrastes texte `brand-600` → `brand-700` et `on-brand` pleins corrigés), workflow GitHub Actions `.github/workflows/ci.yml` (lint, typecheck, Vitest, build, E2E).
> - **Relances WhatsApp sans accord préalable** : migration `0011_whatsapp_no_optin.sql` (à appliquer dans Supabase), envoi dès qu'un numéro valide est enregistré, écran `/consentements` transformé en « Désinscriptions » (`STOP`/`ARRET`/`DESABONNER` toujours bloquant). Détail dans `DECISIONS.md` et `RUNBOOK.md`.
> - La configuration production (5.4) est faite : `https://schoolhub-bj.vercel.app`, 14 variables Vercel, domaine public sans SSO, redirect URLs Supabase et cookie parent `Secure` vérifiés.
> - Restent ouverts : 5.3 (premier envoi WhatsApp réel et passage FedaPay live) et 5.5 (2 marqueurs légaux : IFU et RCCM + relecture juriste). Les six e-mails applicatifs ont été vérifiés en réel le 22 décembre 2026.
> - **Migrations sur base vierge et RLS (P2, 20 décembre 2026)** : `tests/supabase-migrations-rls.test.ts` rejoue `0001` à `0011` sur une base PostgreSQL vierge (PGlite) et teste l'isolation RLS des deux rôles (directeur et secrétariat), entre écoles, ainsi que les tables serveur (`payment_receipts`, `parent_access`, `email_log`), l'export admin et la suppression complète d'une école. 10 tests ajoutés : **57 fichiers, 324/324 tests passés** ; `lint`, `typecheck` et `build` verts.
> - **FedaPay (21 décembre 2026)** : adaptateur réel `PAYMENT_GATEWAY=fedapay` (création de transaction XOF, repli `/token`, métadonnées école/facture), webhook `/api/webhooks/payment` avec signature `X-FEDAPAY-SIGNATURE` (`t=...,s=...`), idempotence, contrôle du montant et garde anti-double-crédit ; tests `tests/v2-fedapay*.test.ts`, `tests/v2-payment-gateway.test.ts`, `tests/v2-webhook.test.ts` et `tests/v2-config.test.ts`. **Recette Sandbox réelle validée en production** sur une école de test supprimée depuis : échec (`0197000001`) tracé sans changer la facture, succès (`64000001`) avec licence activée, facture `paid` et webhook `transaction.approved` ; rejeu, montant erroné, seconde transaction sur facture payée et mauvaise signature vérifiés (200 `duplicate`/`ignored`, 401). Trois bugs de production corrigés au passage (`a6e83bf`, `c297ec2`) : persistance de `invoice_kind`/`plan_id` et filtre par type dans `createAnnualInvoice`, abonnement provisoire pour le premier paiement d'une école sans ligne `subscriptions`, retrait de `plan_version` de l'insertion `subscription_invoices`. Le compte live FedaPay n'est pas encore validé ; les clés Sandbox restent en place.

---

## 1. Résumé exécutif

**Ce qui marche :** le socle V1 complet (connexion, années/classes/barème, élèves, import CSV, paiements, soldes, retards, rappels manuels), la V2 (file d'envoi, consentement, plafonds, coûts, webhooks, abonnement), la V2.1 historique, la V2.2 (licence 100 000 FCFA + maintenance 30 000 FCFA/an, inscription libre, essai 30 jours), la V2.3 (reçus publics), la conformité légale (5 pages + pied de page), la navigation (menu latéral bureau + barre mobile) et l'indexation (`robots.txt`, `sitemap.xml`, `/llms.txt`, JSON-LD).

**Ce qui est vérifié maintenant :** `lint` 0 erreur, `tsc` 0 erreur, **325/325 tests**, `build` de production OK. Le parcours réel inscription → confirmation → connexion → configuration → élève → paiement → reçu → WhatsApp (mock) → consentement → navigation a été déroulé dans un navigateur le 12 décembre 2026, puis les données de test ont été supprimées. Depuis, WhatsApp Meta, Brevo/SMTP et FedaPay (Sandbox) ont été configurés et testés séparément ; la recette FedaPay Sandbox de bout en bout a été validée en production le 21 décembre 2026 (paiement, échec, webhook signé, idempotence, anti-double-paiement).

**Ce qui casse :**
1. **Renouvellement de la maintenance bloqué à partir de la 2e année** (bug confirmé par reproduction, section 5.1). Le premier paiement de maintenance passe ; l'année suivante, l'application répond « Cette facture est déjà réglée » et ne crée aucune nouvelle facture.
2. **Tarification annuelle historique encore exposée** dans `/admin/abonnements` (prix par élève 500 FCFA, plancher 150) alors que le flux actif est la licence 100 000 + 30 000 FCFA (section 5.2). Risque de confusion, pas d'impact sur le prix facturé par `/abonnement`.
3. **Recette réelle partiellement validée** : les **six e-mails applicatifs** ont été envoyés via Brevo et livrés (`delivered`) le 22 décembre 2026 ; le paiement FedaPay Sandbox est validé de bout en bout en production (reste la validation du compte live et le passage aux clés live) ; **WhatsApp réel reste bloqué par Meta** (`#2655011` sur un numéro `+229` comme sur un numéro belge ayant pourtant reçu l'OTP) et `PRODUCTION_SENDING=false` reste requis.
4. **Mentions légales incomplètes** : 11 marqueurs `[À COMPLÉTER …]` dans `src/lib/legal.ts`, plus la relecture juridique (gestes humains).
5. **Aucune CI ni test d'interface automatisé** : les vérifications sont lancées à la main et le parcours navigateur a été contrôlé manuellement.

---

## 2. Architecture en un coup d'œil

| Couche | Emplacement | Rôle |
| --- | --- | --- |
| Pages et routes | `src/app/**` | 32 pages (dont `page.tsx` racine), 7 routes API, `robots.ts`, `sitemap.ts`, `llms.txt` |
| Composants | `src/components/**` | Formulaires, listes, `AppSidebar`, `BottomNav`, `legal/*`, `v2/*`, `admin/*` |
| Domaine V1 | `src/lib/domain/**` | Calculs purs : soldes, échéances, téléphone béninois, droits, rappels |
| Règles V2 | `src/lib/v2/**` | Envoi, idempotence, coûts, abonnement, licence, essai, reçus, webhooks |
| Persistance | `src/lib/repository/**`, `src/lib/v2/repository.ts` | `AppRepository` et `V2Repository` : doubles locaux de test + implémentations Supabase |
| Écritures V1 | `src/lib/server/actions.ts` | Server Actions zod → permissions → repository → audit |
| Écritures V2 | `src/lib/server/v2-actions.ts` | Point d'entrée unique `submitV2Action` : zod, session, rôle, repository, audit |
| Légal | `src/lib/legal.ts`, `src/components/legal/**` | Identité éditeur, hébergeurs, prix, durées, pied de page, mise en page des documents |
| Base | `supabase/migrations/0001` à `0009` | Schéma, RLS, fonctions d'export/suppression, tables V2/V2.1/V2.2/V2.3 |

Règles structurantes respectées : interface 100 % française, montants FCFA entiers, fuseau `Africa/Porto-Novo`, aucun secret côté client, aucun numéro ni corps de message journalisé en clair (`src/lib/logger.ts`), aucune suppression de paiement (annulation motivée et tracée dans `audit_log`), mode Supabase uniquement (le mode démo a été retiré).

---

## 3. Historique et jalons livrés

| Jalon | Contenu | État |
| --- | --- | --- |
| J1 | Stack, contrats de données, authentification, rôles, RLS | Livré |
| J2 | Écoles, années, classes, élèves, import CSV, administration plateforme | Livré |
| J3 | Barème et génération des échéances | Livré |
| J4 | Paiements, audit, annulation motivée | Livré |
| J5 | Soldes, statuts, retards, fiche élève | Livré |
| J6 | Rappels V1, modèles, liens `wa.me` | Livré |
| J7 | Tableau de bord, agrégats, export CSV des retards | Livré |
| J8 | Finitions, README, déploiement (la démo locale a été retirée en V2.3) | Livré |
| V2 (7 jalons) | Outbox, planificateur, webhooks, consentement, coûts, abonnements, durcissement | Livré, adaptateurs `mock` par défaut |
| V2.1 | Forfait annuel par effectif, statuts, alertes, exceptions | Livré, **supplanté par la V2.2** (conservé pour l'historique) |
| V2.2 | Licence 100 000 FCFA + maintenance 30 000 FCFA/an, inscription libre, essai 30 j, conservation/purge | Livré |
| V2.3 | Reçus `REC-AAAA-NNNNN`, page publique `/recu/[token]`, envoi transactionnel, import CSV, mode Supabase uniquement | Livré |
| J9 | Conformité légale : 5 pages, pied de page, case CGV à l'inscription, `robots`/`sitemap`/`llms.txt`, JSON-LD, métadonnées FR | Livré, marqueurs à compléter |
| J10 | Menu latéral bureau, barre mobile conservée, reçu public sans menu, correctifs `SetupForm` et `APP_URL` | Livré |

---

## 4. Ce qui est fait et fonctionne

### 4.1 Authentification, rôles et comptes

- **Connexion / déconnexion** : e-mail + mot de passe Supabase Auth, limitation de débit par IP (`consumeRateLimit`), bouton « Afficher le mot de passe ». Déconnexion depuis le bas du menu latéral sur ordinateur et depuis l'en-tête sur mobile (testé en réel).
- **Rôles** : directeur (toutes les écritures), secrétariat (élèves, paiements, rappels), administrateur plateforme (`/admin`, `/admin/couts`, `/admin/abonnements`). Contrôle `canAccessSchool` / `canPerformAction` dans `actions.ts` et dans `submitV2Action`.
- **Mot de passe oublié / nouveau mot de passe** : flux réparé (commit `78ee232`), pages `/connexion/mot-de-passe-oublie` et `/connexion/nouveau-mot-de-passe`.
- **Compte non rattaché à une école** : écran « Compte non rattaché » avec déconnexion, sans boucle de redirection.

### 4.2 Inscription libre, essai et licence (V2.2)

- `/inscription` crée école + directeur + compte Auth via la RPC `register_school_account` (une école par e-mail, un WhatsApp par école), avec case d'acceptation des CGV/CGU/confidentialité.
- Page « Vérifiez votre boîte e-mail » avec renvoi limité (1/min, 5/h) ; la connexion reste impossible avant confirmation.
- L'essai de 30 jours démarre à la confirmation de l'e-mail (trigger sur `email_confirmed_at`). Pendant l'essai : tout est utilisable sauf les relances WhatsApp (`/rappels` verrouillé, outbox refusée côté serveur et base).
- Fin d'essai : lecture seule, puis e-mails J30/J53 et marquage J46, purge J60 (`scripts/purge-schools.mjs`, `--dry-run` par défaut, jamais une école ayant payé).
- `/abonnement` affiche la licence 100 000 FCFA puis la maintenance 30 000 FCFA/an, les factures et le bouton de paiement. En local la passerelle est `mock` : le paiement simulé active bien la licence et ouvre les relances (couvert par les tests `v2-1-*` et `licence.test.ts`).
- Versionnage des prix : `price_plans` (`code` + `version` uniques), factures figées avec `plan_id` / `plan_version`.
- **Vérifié en réel** : inscription, e-mail affiché, confirmation (via API admin Supabase), connexion, tableau de bord en essai avec badge « Période d'essai — 30 jours restants », verrouillage de `/rappels`.

### 4.3 Années, classes, barème, élèves

- `/annees-classes` : création d'année, classe, barème par classe, génération de 1 à 10 échéances.
- `/eleves`, `/eleves/nouveau`, `/eleves/[id]`, `/eleves/[id]/modifier` : recherche, filtres par classe et statut, fiche élève, contacts parents, consentement WhatsApp.
- Import CSV avec modèle téléchargeable (`/import`, `/api/modele-csv`), validation et normalisation des numéros béninois (`01` + 8 chiffres, anciens numéros à 8 chiffres, `+229` / `00229`).
- **Correctif J10** : `SetupForm` retombe sur le premier élément disponible quand les listes arrivent après le premier rendu ; les boutons « Créer la classe », « Enregistrer le barème » et « Générer les échéances » ne restent plus désactivés.
- **Vérifié en réel** : année 2026-2027, classe 6e, barème 150 000 FCFA, génération des échéances, élève Awa Dossou avec parent et consentement.

### 4.4 Paiements, soldes et reçus (V1 + V2.3)

- `/paiements/nouveau` : élève, montant, date, mode (espèces, mobile money, virement), référence facultative. Le paiement est imputé aux échéances les plus anciennes ; aucun paiement n'est supprimable, seulement annulable avec motif et trace dans `audit_log`.
- Soldes et statuts (soldé, à jour, partiel, en retard) calculés par des fonctions pures testées (`balance.test.ts`, `installments.test.ts`, `report.test.ts`). `/retards` et `/api/retards.csv` pour la relance et l'export.
- **Reçus** : chaque paiement génère un reçu `REC-AAAA-NNNNN` (séquence par école et par année, unicité en base, 5 tentatives en cas de course sur le numéro), lien public `/recu/[token]` protégé par un jeton opaque de 24 caractères (18 octets aléatoires base64url), page en `noindex`, mention « document non fiscal », impression navigateur. Table `payment_receipts` en RLS fermée (service role uniquement), ajoutée à l'export et à la suppression d'école (migration `0009`).
- Le reçu part automatiquement au parent sur WhatsApp (règle outbox `receipt`, autorisée pendant l'essai, consentement et plafonds vérifiés), avec boutons de secours « Ouvrir le reçu » et « Renvoyer sur WhatsApp ».
- **Vérifié en réel** : deux paiements (50 000 puis 1 000 FCFA), reçus `REC-2026-00001` et `REC-2026-00002`, solde restant correct, page publique accessible sans compte, centrée, sans menu d'école ni pied de page, liens `wa.me` avec le bon numéro international et le bon domaine.

### 4.5 WhatsApp, consentement, coûts et webhooks (V2)

- Chaîne d'envoi : planificateur idempotent, clé `(école, élève, échéance, règle, date civile Porto-Novo)`, heures calmes 20 h–7 h, plafonds quotidien et mensuel, arrêt automatique à 100 %, consentement obligatoire (retrait `STOP`/`ARRET`/`DESABONNER` annule les messages planifiés).
- `/envois/apercu`, `/messages`, `/consentements`, `/admin/couts` : aperçu, suivi de livraison, historique et formulaire imprimable, consommation et export CSV des coûts.
- Webhooks `/api/webhooks/whatsapp`, `/inbound`, `/payment` : signature HMAC-SHA256 sur le corps brut avec horodatage (tolérance 5 minutes), comparaison à temps constant, idempotence par identifiant d'événement, limitation de débit. Sans secret configuré, la requête est refusée (401).
- Cron `GET /api/cron/daily` (7 h UTC = 8 h Porto-Novo) protégé par `Authorization: Bearer <CRON_SECRET>`.
- `PRODUCTION_SENDING=false`, `WHATSAPP_ADAPTER=mock`, `PAYMENT_GATEWAY=mock`, `ALLOWED_TEST_NUMBERS` vide par défaut : aucun envoi réel ni paiement réel possible sans configuration explicite.
- **Vérifié en réel (adaptateur mock)** : paiement → message outbox « Envoyé · 0 FCFA » listé dans `/messages`, consentement du parent enregistré dans `/consentements`, lien `wa.me` correct. **Non vérifié** : livraison réelle via un prestataire WhatsApp, réception de vrais webhooks, encaissement réel.

### 4.6 Administration plateforme

- `/admin` : liste des écoles, réglage du délai de grâce, accès à la tarification.
- `/admin/abonnements` : plan tarifaire versionné (`PricePlanForm`), tableau des abonnements par école, exceptions par école avec motif tracé (voir toutefois l'incohérence 5.2 sur le formulaire annuel historique).
- `/admin/couts` : interrupteur général d'envoi, consommation par école, alertes, export CSV.

### 4.7 Conformité légale et lisibilité (jalon 9)

- Cinq pages publiques reliées par `LegalFooter` sur tous les écrans connectés : `/mentions-legales`, `/conditions-generales-de-vente`, `/conditions-utilisation`, `/politique-confidentialite`, `/contact`.
- Textes fondés sur le code réel (licence, maintenance, essai, remboursement 30 jours, conservation 60 jours, sous-traitants effectivement utilisés), rédigés pour un éditeur au Bénin et une clientèle professionnelle béninoise : Code du numérique et APDP, pas de revendication RGPD stricte, pas de droit de rétractation de 14 jours, pas de médiateur.
- Identité de l'éditeur, hébergeurs, sous-traitants, prix et durées centralisés dans `src/lib/legal.ts` ; `tests/legal.test.ts` vérifie la cohérence prix/délais et l'existence des pages liées.
- Pas de bandeau cookies : uniquement deux cookies de session `httpOnly`, aucune mesure d'audience, aucun script tiers, polices auto-hébergées.
- `robots.txt`, `sitemap.xml`, `/llms.txt` et JSON-LD `Organization` + `SoftwareApplication` sur l'accueil ; espaces de gestion et `/recu/` exclus de l'indexation ; métadonnées et Open Graph en français.
- **Vérifié en navigateur** : les 5 pages, le pied de page, `robots.txt`, `sitemap.xml`, `llms.txt`, JSON-LD, mobile 390 px sans débordement, 0 erreur console. `APP_URL` local corrigé de 3001 à 3000 pour que tous les liens générés soient justes.

### 4.8 Navigation et interface (jalon 10)

- **Bureau (≥ 768 px)** : `AppSidebar`, menu latéral fixe à gauche, 12 entrées en 4 groupes (Pilotage, Communication, Structure, Compte), état actif `aria-current`, e-mail + rôle + déconnexion en bas. Vérifié à 768, 1024 et 1440 px : aucun débordement horizontal, contenu centré dans l'espace restant.
- **Mobile (< 768 px)** : `BottomNav` conservée (Accueil, Élèves, Paiement, Retards, Rappels, Plus), feuille « Plus » avec les 7 écrans secondaires, déconnexion dans l'en-tête. Vérifié à 390 px : barre et feuille fonctionnelles, pied de page atteignable au-dessus de la barre.
- Définitions et icônes partagées (`navigation.ts`, `nav-icons.tsx`) : aucune duplication.
- **Vérifié en réel** : les 12 entrées du menu répondent, affichent le bon titre et le bon état actif ; déconnexion → page publique sans menu → reconnexion → tableau de bord avec menu. `/rappels` affiche bien le verrouillage d'essai.

### 4.9 Sécurité et confidentialité

- Clés Supabase : `NEXT_PUBLIC_*` limitées à l'URL et à la clé anonyme ; la clé `service_role` n'est lue que côté serveur. Aucun secret dans le dépôt (`.env.local` ignoré par Git, vérifié).
- RLS activée sur les tables métier ; `payment_receipts` en RLS fermée, accès public uniquement via le serveur avec un jeton opaque.
- Journalisation structurée avec masquage (`src/lib/logger.ts`) : numéros, corps de message et secrets jamais en clair. Aucun jeton de reçu n'est journalisé.
- Webhooks signés, rejeu sans effet, comparaison à temps constant ; cron protégé par secret ; limitation de débit sur la connexion et les webhooks.
- Export et suppression d'école réservés aux `platform_admins` (`export_school_data`, `delete_school_data`), qui couvrent les tables V1 et V2 jusqu'aux reçus. La purge réelle des écoles en essai non converti reste un acte explicite (`PURGE_AUTOMATIQUE=false`).

---

## 5. Ce qui casse, ce qui est incomplet ou risque

### 5.1 BUG — Renouvellement de la maintenance impossible à partir de la 2e année — **corrigé par `86b3a74`**

- **Où** : `src/lib/server/v2-actions.ts`, fonction `findInvoiceForRequest` (lignes 139-148), utilisée par `startCheckout` (l. 455) et `generateInvoice` (l. 265).
- **Cause** : la fonction cherche toute facture non annulée du même type (`invoiceKind === "maintenance"`) **sans filtrer sur sa période ou son libellé**. Après le premier paiement de maintenance, cette facture reste « paid » pour toujours. Un an plus tard, quand `maintenanceDueAt` est dépassé, `nextLicenceInvoice` demande bien une maintenance, mais `findInvoiceForRequest` retrouve l'ancienne facture payée et la réponse est « Cette facture est déjà réglée : aucun nouveau paiement n'est nécessaire. » Aucune nouvelle facture n'est créée, donc aucun encaissement n'est possible pour la 2e année de maintenance.
- **Reproduction confirmée le 15 décembre 2026** (test temporaire exécuté puis retiré) : école avec licence payée le 2025-12-01, maintenance due le 2026-12-01, une facture de maintenance 2025-12-01 payée. Appel `submitV2Action({ type: "startCheckout" })` → `{ ok: true, notice: "Cette facture est déjà réglée : aucun nouveau paiement n'est nécessaire." }` ; une seule facture en base avant et après, au lieu de deux.
- **Impact** : à partir de décembre 2027 pour les écoles créées fin 2026, la maintenance ne peut plus être facturée automatiquement ni par `/abonnement`, ni par `generateInvoice` côté administration. Les écoles restent actives sans être relancées pour la maintenance.
- **Non couvert par les tests** : `tests/v2-1-actions.test.ts` vérifie la licence initiale et le cas « licence et maintenance à jour », jamais le renouvellement de la maintenance.
- **Correctif suggéré** : faire correspondre la facture existante à la demande courante (par exemple par `academicYearLabel` — qui contient déjà la date d'échéance — ou par `periodStart` / `periodEnd`), puis ajouter un test de régression « 2e année de maintenance : une deuxième facture est créée, l'ancienne reste payée ». Non appliqué dans cet audit : à valider.

### 5.2 Incohérence — Tarification annuelle historique encore active dans l'administration — **corrigé par `86b3a74`**

- `/abonnement` et `submitV2Action` facturent bien le plan licence : 100 000 FCFA la 1re année, puis 30 000 FCFA/an (`LICENCE_DEFAULTS`, `price_plans`).
- Mais `/admin/abonnements` monte encore `AnnualBillingForm` (`src/app/admin/abonnements/page.tsx:107`), avec les réglages par effectif `ANNUAL_DEFAULTS` (`src/lib/v2/annual-config.ts:3-12` : **500 FCFA par élève et par an, tranche de 50, plancher 150 élèves**), et l'action `setAnnualBillingSettings` reste ouverte aux administrateurs. L'action `setSchoolBillingOverride` et `RUNBOOK.md` (§ « Définir une exception par école ») décrivent aussi des exceptions par prix unitaire/tranche/plancher, ce qui ne correspond plus aux exceptions d'un plan licence.
- Effet concret : un administrateur peut modifier des réglages qui n'ont plus d'effet sur les nouveaux flux, et l'écran laisse croire que le prix dépend encore de l'effectif. Le README (§ 5.5) et l'accueil annoncent pourtant 100 000 + 30 000 FCFA. Les factures annuelles historiques restent lisibles — c'est voulu — mais le formulaire et les exceptions devraient être clairement étiquetés « historique » ou retirés des actions courantes.
- À noter aussi : `tests/legal.test.ts` lit `refundDays` depuis `ANNUAL_DEFAULTS` (même valeur 30 que `LICENCE_DEFAULTS`, donc le test passe, mais la source n'est pas la bonne).

### 5.3 Non vérifié en conditions réelles (adaptateurs `mock`)

- **WhatsApp** : aucun envoi réel via un prestataire. Les modèles transactionnels (`docs/whatsapp-templates.md`) doivent être approuvés par le prestataire, et `WHATSAPP_PROVIDER_NAME`, `TARIF_PAR_MESSAGE_XOF`, `PLAFOND_MESSAGES_PAR_ECOLE_PAR_MOIS` restent à renseigner. Le circuit outbox/consentement/plafonds est testé en unitaire et en local (mock).
- **Paiement de la licence** : passerelle `mock` par défaut ; **FedaPay** est disponible via `PAYMENT_GATEWAY=fedapay` (transaction XOF, jeton de paiement, webhook `X-FEDAPAY-SIGNATURE` vérifié, idempotence et garde anti-double-paiement couvertes par `tests/v2-fedapay*.test.ts`). La recette Sandbox réelle a été validée en production le 21 décembre 2026 (échec, succès, webhook signé, rejeu, montant erroné, seconde transaction et mauvaise signature) ; le passage live reste à faire après validation du compte FedaPay. Le mode `http` générique est conservé.
- **E-mails** : le SMTP Supabase Auth via Brevo a été validé en réel le 21 décembre 2026 (confirmation reçue avec le nom `SchoolHub`). Les **six e-mails applicatifs** (`welcome`, `trial_reminder_7`, `trial_reminder_1`, `trial_ended`, `deletion_warning_30`, `deletion_warning_7`) ont été envoyés via l'API Brevo réelle le 22 décembre 2026 et sont tous `delivered` dans les événements Brevo ; l'expéditeur affiché est `SchoolHub`. L'idempotence `email_log` et le cycle quotidien restent couverts par les tests unitaires. Les e-mails restent en `mock` par défaut tant que `BREVO_API_KEY`/`EMAIL_FROM` sont absents.
- **Migrations Supabase** : `0001` à `0009` déclarées appliquées sur le projet, mais l'audit ne les a pas rejouées sur une base vierge ; la RLS n'a pas de test d'intégration automatisé (vérification par lecture des migrations et essai réel sur le projet existant).

### 5.4 Configuration locale et préparation production

- `.env.local` local : `APP_URL=http://localhost:3000` (corrigé pendant le test ; fichier non versionné). En production, `APP_URL` devra pointer sur le domaine public, faute de quoi les liens de reçu envoyés sur WhatsApp et les URL de `sitemap.xml` / `robots.txt` / `llms.txt` seront faux. Sur un déploiement public, ajouter le domaine aux Redirect URLs Supabase (`/auth/confirmation`).
- `robots.txt`, `sitemap.xml` et `/llms.txt` sont générés à la compilation : changer `APP_URL` impose un nouveau build.
- Renseigner aussi : `CRON_SECRET`, `WHATSAPP_WEBHOOK_SECRET`, `PAYMENT_WEBHOOK_SECRET`, secrets des prestataires, `WHATSAPP_FROM_NUMBER`, `BREVO_API_KEY`, `EMAIL_FROM`. Tant qu'ils sont vides, le cron et les webhooks répondent 401 (comportement sûr) et les envois restent simulés.

### 5.5 Mentions légales à compléter par un humain

- **11 marqueurs `[À COMPLÉTER …]`** dans `src/lib/legal.ts` : nom et prénom(s) de l'exploitant, adresse, ville, IFU, RCCM, téléphone, e-mail de contact, ville de juridiction, adresse de Supabase Inc., prestataire de paiement et son pays.
- Vérifier la région réelle du projet Supabase et l'adresse exacte de l'hébergeur avant publication.
- Relecture par un juriste béninois recommandée ; trancher la question d'une annexe DPA avec les écoles.
- Les prix publiés dans les CGV doivent rester alignés sur `LICENCE_DEFAULTS` (100 000 / 30 000 FCFA) après toute modification tarifaire.

### 5.6 Qualité et outillage

- **Aucune intégration continue** (pas de `.github/workflows`) : lint, typecheck, tests et build ne tournent que manuellement. Le build et le serveur de développement partagent `.next` : lancer `npm run build` pendant que `next dev` tourne casse le build (observé pendant l'audit) ; arrêter le serveur avant.
- **Aucun test d'interface ni E2E automatisé** : les composants, le menu latéral, la barre mobile, le reçu public et les pages légales sont vérifiés manuellement dans un navigateur. Les tests couvrent les fonctions pures, les dépôts locaux et les Server Actions.
- **Aucun audit d'accessibilité automatisé** (axe/Lighthouse) : les bons réflexes sont en place (`aria-current`, `aria-label`, focus visible, cibles tactiles ≥ 40 px), mais aucun contrôle outillé n'est archivé.
- `next lint` est déprécié par Next.js 15 et devra migrer vers ESLint CLI avant Next 16. `tsconfig.tsbuildinfo` est généré à la racine.
- La lenteur du build (téléchargement `next/font/google` à la compilation) peut échouer ponctuellement en cas de réseau instable ; relancer le build suffit.
- **Limites produit assumées** (README § 9) : pas de paiement des frais par les parents en ligne, pas d'espace parent, pas d'application native, pas d'inscription en ligne ni de notes, pas de renouvellement automatique du token Supabase ; le cron Vercel Hobby ne passe qu'une fois par jour, donc une heure d'envoi personnalisée ou une relance à +5/+30 minutes peut être décalée au passage suivant.

---

## 6. Vérifications exécutées pour cet audit

| Vérification | Commande / moyen | Résultat |
| --- | --- | --- |
| Lint | `npm run lint` | 0 avertissement, 0 erreur |
| Types | `npx tsc --noEmit` | 0 erreur |
| Tests | `npm test` | 57 fichiers, **325/325 tests passés** (mis à jour le 21 décembre 2026) |
| Build | `npm run build` (serveur de dev arrêté) | Compilation, vérification des types et génération des pages OK (44 entrées de build) |
| Bug maintenance | Test temporaire Vitest sur le dépôt local (exécuté puis retiré) | **Bug reproduit** : pas de 2e facture, message « déjà réglée » |
| Dépôt Git | `git status`, `git log`, `git check-ignore` | Arbre propre, 46 commits, `.env.local` ignoré, aucun secret suivi |
| Sécurité | Lecture de `webhook.ts`, `config.ts`, cron, `v2-actions.ts`, migrations `0009` | Signature HMAC à temps constant, refus si secret absent, RLS fermée sur les reçus |
| Navigation et reçu | Navigateur réel : 12 entrées, 390 / 768 / 1024 / 1440 px, déconnexion/reconnexion | Tous les liens répondent, aucun débordement, bon état actif |
| Parcours complet | Navigateur réel (12 décembre 2026) : inscription → confirmation → connexion → année/classe/barème → élève → 2 paiements → reçus → message WhatsApp mock → consentement → navigation | Parcours réussi ; données de test supprimées depuis (école et compte supprimés, reçu en 404, accueil public de retour) |
| Documents légaux | Navigateur : 5 pages, pied de page, `robots.txt`, `sitemap.xml`, `/llms.txt`, JSON-LD, 0 erreur console | Conformes, 11 marqueurs à compléter |

---

## 7. Plan d'action recommandé

| Priorité | Action | Nature |
| --- | --- | --- |
| P0 | Corriger le renouvellement de la maintenance (5.1) et ajouter le test de régression 2e année | Code + test |
| P1 | Trancher le sort du formulaire annuel historique et des exceptions par effectif dans `/admin/abonnements` ; mettre à jour `RUNBOOK.md` § exceptions et `tests/legal.test.ts` (`refundDays` depuis `LICENCE_DEFAULTS`) | Code + doc, décision |
| P1 | Compléter les 11 marqueurs de `src/lib/legal.ts`, vérifier la région Supabase, faire relire les documents par un juriste | Humain |
| P1 | Configurer le domaine (`APP_URL`), les Redirect URLs Supabase, `CRON_SECRET`, les secrets webhooks, Brevo et les prestataires retenus ; faire un envoi WhatsApp réel et un paiement réel sur numéros/comptes de test | Humain + recette |
| P2 | Ajouter une CI (lint, typecheck, tests, build) et un test de fumée E2E du parcours principal | Outillage |
| P2 | Vérifier les migrations sur une base vierge et ajouter un test d'intégration RLS des deux rôles | Tests |
| P2 | Migrer `next lint` vers ESLint CLI avant Next 16 ; ajouter un contrôle d'accessibilité outillé | Outillage |

---

## 8. Pour reproduire les vérifications

```bash
# Arrêter d'abord le serveur de développement s'il tourne sur le port 3000
npm run lint && npm run typecheck && npm test && npm run build
npm run dev   # http://localhost:3000
```

Parcours manuel : `/inscription` → confirmer l'e-mail → `/connexion` → `/annees-classes` → `/eleves/nouveau` → `/paiements/nouveau` → reçu → `/messages` → `/consentements` → entrées du menu latéral (bureau) ou barre du bas + « Plus » (mobile) → déconnexion.
