# PLAN — V1 « Suivi des frais de scolarité »

> Décision initiale (remplacée) : démo 100 % locale. Depuis la V2.3, l'application fonctionne **uniquement avec Supabase** ; le mode démo local a été retiré (voir `DECISIONS.md`).

## Principle directeur
Un seul contrat de données (`AppRepository`) avec deux implémentations : `LocalRepository` (double de test, fichier JSON temporaire) et `SupabaseRepository` (production, RLS). Seule l'implémentation Supabase est branchée sur l'interface. Les calculs financiers et les règles de rappel sont des fonctions pures testées avec Vitest. Toute écriture passe par une Server Action zod + audit_log.

## Jalons

### Jalon 1 — Installation, authentification, rôles, RLS
- [x] Scaffold Next.js App Router + TS + Tailwind + npm, scripts lint/typecheck/test.
- [x] Types métier et contrat `AppRepository` (`getSnapshot`, `apply`).
- [x] Migrations SQL : tables, contraintes, RLS par `school_id`, fonctions export/suppression.
- [x] Auth Supabase + session serveur ; rôles director/secretary/platform admin.
- [x] Tests : isolation RLS (politiques), session/rôles.
- [x] Vérification `npm run lint && npm run typecheck && npm test` + commit.

### Jalon 2 — Écoles, années, classes, élèves, import CSV
- [x] Admin plateforme : créer école, inviter directeur, statut abonnement, fin d'essai.
- [x] CRUD années/classes ; recherche élèves, filtre classe, création/modification/archivage.
- [x] Parents (principal + secondaire), consentement WhatsApp.
- [x] Import CSV : modèle téléchargeable, aperçu ligne par ligne, doublons nom+classe.
- [x] Tests : normalisation téléphone Bénin, import CSV, doublons.
- [x] Vérification + commit.

### Jalon 3 — Barème et échéances
- [x] Frais par classe, génération 1–10 tranches, répartition égale avec reste en fin.
- [x] Ajustements individuels avec motif obligatoire.
- [x] Tests : arrondis, montants négatifs, bornes 1 et 10.
- [x] Vérification + commit.

### Jalon 4 — Paiements et audit
- [x] Saisie rapide (3 interactions), date par défaut aujourd'hui (Africa/Porto-Novo).
- [x] Paiements valides/annulés, annulation avec motif, jamais de suppression.
- [x] Historique par élève + audit_log.
- [x] Reçu WhatsApp prêt à l'envoi.
- [x] Tests : imputation ancienne échéance d'abord, sommes, statut annulé.
- [x] Vérification + commit.

### Jalon 5 — Soldes, statuts, retards, fiche élève
- [x] Calculs purs : dû, payé, solde, retard, statut textuel.
- [x] Liste élèves avec filtres classe/statut, tri retard, totaux.
- [x] Fiche élève : échéancier, paiements, rappels ouverts.
- [x] Tests : statuts (Soldé / À jour / Partiel / En retard), retards non négatifs.
- [x] Vérification + commit.

### Jalon 6 — Rappels, modèles, liens WhatsApp
- [x] Règles par école (3 jours avant, jour J, tous les 7 jours, max 3 retards).
- [x] 4 modèles avec variables, édition réservée directeur.
- [x] `MessageProvider` + `WhatsAppLinkProvider` ; `wa.me` encodé ; confirmation « Envoyé ».
- [x] Consentement manquant -> aucun rappel proposé ; montant nul -> aucun rappel.
- [x] Lien WhatsApp : ouverture directe, aucun envoi serveur en V1.
- [x] Tests : règles de rappel, rendu des modèles, filtrage consentement.
- [x] Vérification + commit.

### Jalon 7 — Tableau de bord et export CSV
- [x] Totaux attendu/encaissé/reste/retard, nombre d'élèves concernés.
- [x] Retards par classe, paiements récents, export CSV des retards.
- [x] Tests : agrégats.
- [x] Vérification + commit.

### Jalon 8 — Finitions, README, déploiement
- [x] Jeu de démonstration local (retiré en V2.3 au profit du mode Supabase uniquement).
- [x] README, AGENTS.md, DECISIONS.md, .env.example.
- [x] Vérification finale + commit + résumé.

## Commandes
`npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

Vérification finale : lint, typecheck, tests Vitest et build de production passent.

## Jalon 9 — Conformité légale (après V2.3)

- [x] `src/lib/legal.ts` : identité de l'éditeur, hébergeurs, sous-traitants, prix et durées de conservation en une seule source.
- [x] `/mentions-legales`, `/conditions-generales-de-vente`, `/conditions-utilisation`, `/politique-confidentialite`, `/contact`.
- [x] `LegalFooter` monté dans `layout.tsx` et liens ajoutés au pied de page de l'accueil public.
- [x] Case d'inscription étendue aux conditions de vente ; message zod aligné.
- [x] Métadonnées françaises, `metadataBase`, Open Graph ; `robots.ts`, `sitemap.ts`, `/llms.txt`, JSON-LD sur l'accueil.
- [x] Aucun bandeau cookies : deux cookies de session strictement nécessaires, documentés.
- [x] `tests/legal.test.ts` : cohérence prix/délais et existence des pages liées.
- [ ] Compléter les 2 valeurs `[À COMPLÉTER …]` restantes de `src/lib/legal.ts` (IFU et RCCM) — geste humain. L'adresse (Agla, rue de la Pharmacie Archange, Cotonou) et la région du projet Supabase (Central EU / Francfort, `eu-central-1`) sont renseignées ; téléphone, e-mail, prestataire de paiement et adresse Supabase l'étaient déjà.
- [ ] Vérifier l'adresse exacte de l'hébergeur avant publication et faire relire les documents par un juriste.

Point non applicable assumé : le RGPD au sens strict ne s'applique pas (éditeur et clientèle au Bénin). Les textes renvoient au Code du numérique béninois et à l'APDP, avec un niveau d'exigence aligné sur le RGPD.

## Jalon 10 — Coquille de navigation et reçu public

- [x] Menu latéral fixe à gauche dès 768 px (`AppSidebar`), regroupé en Pilotage, Communication, Structure, Compte.
- [x] Barre du bas conservée sous 768 px (`BottomNav`), avec un libellé court « Paiement » pour la cinquième entrée.
- [x] Définitions et icônes partagées (`navigation.ts`, `nav-icons.tsx`) : aucune duplication entre les deux menus.
- [x] Contenu centré dans l'espace restant ; pied de page légal toujours atteignable en bas de page.
- [x] Reçu public `/recu/[token]` : ni menu latéral, ni pied de page, titre sans suffixe dupliqué.
- [x] Correctif `SetupForm` : les listes déroulantes retombent sur le premier élément disponible après création de l'année ou de la classe.
- [x] `APP_URL` local aligné sur le port 3000 : les liens de reçu envoyés sur WhatsApp pointent vers le bon hôte.
- [x] Parcours réel vérifié : inscription, confirmation, connexion, année/classe/barème, élève, paiement, reçu, message WhatsApp (adaptateur mock), consentement, navigation complète sur les 12 entrées.

## Jalon 11 — Espace parent en lecture seule

- [x] Migration `0010_parent_access.sql` : table `parent_access`, RLS fermée `service_role`, export sans hachage ni empreinte, suppression avec l'école.
- [x] `src/lib/parent/` : code 8 caractères sans 0/O/1/I/L, scrypt + sel, empreinte HMAC d'unicité, verrouillage 5 échecs / 15 min, session HMAC 14 jours liée au hachage du code.
- [x] Actions V2 `generateParentAccess` / `revokeParentAccess` via `submitV2Action` : rôles, école, audit `parent_access.*` sans le code.
- [x] Bloc « Accès parent » sur la fiche élève : état, dernière connexion, générer/régénérer, copier, lien `wa.me`, révoquer.
- [x] `/parent` publique en `noindex` : formulaire téléphone + code, enfants du seul numéro dans l'école, soldes, échéance, paiements et liens `/recu/[token]`, déconnexion.
- [x] Politique de confidentialité, `.env.example`, README, RUNBOOK, DECISIONS mis à jour.
- [x] Tests : code, session signée, isolation inter-parents/inter-écoles, provision, échecs et verrouillage, ancien code et ancienne session invalidés.
- [x] Migration `0010_parent_access.sql` appliquée dans l’éditeur SQL Supabase et `PARENT_SESSION_SECRET` défini dans `.env.local`.
- [x] Parcours réel navigateur 390 px puis 1024 px (17 décembre 2026) : inscription, configuration, élève, paiement, génération/copie/`wa.me`, mauvais code, portail, reçu, déconnexion, verrouillage 5 échecs/15 min, régénération et révocation, cookie `sf-parent` httpOnly `/parent`, journaux/audit sans numéro ni code, données de test supprimées. Commit `c89e250` poussé sur `espace-parent` (non fusionné dans `main`).

## Jalon 12 — Relances WhatsApp sans accord préalable

- [x] Migration `0011_whatsapp_no_optin.sql` : réactive les parents existants non désinscrits (`whatsapp_consent = true`) et passe le défaut à `true`.
- [x] Politique d'envoi V2 et rappels V1 : un numéro valide suffit ; seul un parent désinscrit (`withdrawn` / `whatsapp_consent = false`) est bloqué. Code d'erreur conservé `consent_missing` pour compatibilité.
- [x] Fiche élève : suppression des cases de consentement ; l'écran `/consentements` devient « Désinscriptions » (désinscrire / réactiver, historique) sans formulaire imprimable.
- [x] Tableau de bord, retards, export CSV, messages et pages légales alignés sur la règle ; migration documentée dans README, RUNBOOK et DECISIONS.
- [x] Tests : envoi autorisé sans événement de consentement préalable, rappel proposé sans accord, blocage sur désinscription ; `lint`, `typecheck`, `test` et `build` verts.

## Jalon 13 — Meta Cloud API (WhatsApp Business)

- [x] Adaptateur `meta` (`src/lib/v2/gateways/whatsapp.ts`) : envoi `type: "template"` (nom, langue, paramètres du corps), repli texte libre, traduction des codes d'erreur Meta (`131026`, `131009`, `131031`, `429`, `5xx`, etc.).
- [x] Construction des paramètres des quatre modèles approuvés (`src/lib/v2/meta-templates.ts`) dans l'ordre documenté, avec surcharge possible par `message_templates.variables`.
- [x] Configuration `WHATSAPP_ADAPTER=meta`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` ; câblage cron, reçus et webhook entrant.
- [x] Webhooks Meta : `GET hub.challenge`, signature `X-Hub-Signature-256`, statuts de livraison et messages entrants (`STOP`) rattachés par numéro ; format interne signé conservé.
- [x] Modèles `rappel_avant_echeance_fr_v1`, `rappel_jour_echeance_fr_v1`, `rappel_retard_fr_v1`, `recu_paiement_fr_v1` soumis dans le compte WhatsApp Business de test (`PENDING`) ; docs (`docs/whatsapp-templates.md`, README, RUNBOOK, DECISIONS) mises à jour.
- [x] Tests : adaptateur Meta, construction des modèles, signatures et payloads Meta ; `lint`, `typecheck`, `test` (293) et `build` verts.
- [ ] Premier envoi réel : bloqué par le bug Meta `+229` (destinataires de test béninois refusés) et l'absence de numéro étranger ; jeton permanent via utilisateur système à créer ; migration `0011` à appliquer en production.

## Qualité et CI (5.6)

- [x] `npm run lint` passe de `next lint` (déprécié) à l'ESLint CLI : `eslint . --ext .ts,.tsx --max-warnings 0`, avec `.eslintignore` (`.next`, `next-env.d.ts`, rapports E2E) et imports de test inutilisés nettoyés.
- [x] Tests E2E Playwright (`e2e/public.spec.ts`, `playwright.config.ts`, `npm run test:e2e`) : accueil + JSON-LD, mentions légales (adresse), politique de confidentialité (région Supabase), connexion, espace parent `noindex`, `robots.txt`/`sitemap.xml` et cron protégé (`401`).
- [x] Audit d'accessibilité automatisé avec axe (`@axe-core/playwright`, règles WCAG A/AA) sur `/`, `/connexion`, `/mentions-legales` et `/parent` ; contrastes corrigés (`text-brand-600` remplacé par `text-brand-700` pour le texte, opacités `text-on-brand/80|90|95` remplacées par `text-on-brand`).
- [x] CI GitHub Actions (`.github/workflows/ci.yml`) sur push et pull request : `npm ci`, lint, typecheck, Vitest, build, installation de Chromium puis E2E + axe, avec rapport Playwright archivé en cas d'échec.
- [x] Migrations `0001` à `0011` rejouées sur une base PostgreSQL vierge avec PGlite (`tests/supabase-migrations-rls.test.ts`, 10 tests) : 30 tables créées, RLS activée partout, valeurs par défaut finales (`price_plans`, `whatsapp_consent`), isolation entre écoles et contrôle directeur / secrétariat / plateforme / `service_role` sur les reçus et accès parent, export et suppression complets d'une école. `npm test` : 54 fichiers, 303 tests passés.
