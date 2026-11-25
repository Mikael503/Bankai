# PLAN — V1 « Suivi des frais de scolarité »

> Décision validée : démo 100 % locale (aucune clé Supabase requise pour l'essayer).

## Principle directeur
Un seul contrat de données (`AppRepository`) avec deux implémentations : `LocalRepository` (démo, fichier JSON local) et `SupabaseRepository` (production, RLS). Les calculs financiers et les règles de rappel sont des fonctions pures testées avec Vitest. Toute écriture passe par une Server Action zod + audit_log.

## Jalons

### Jalon 1 — Installation, authentification, rôles, RLS
- [ ] Scaffold Next.js App Router + TS + Tailwind + npm, scripts lint/typecheck/test.
- [ ] Types métier et contrat `AppRepository` (`getSnapshot`, `apply`).
- [ ] Migrations SQL : tables, contraintes, RLS par `school_id`, fonctions export/suppression.
- [ ] Auth Supabase + session serveur ; rôles director/secretary/platform admin.
- [ ] Tests : isolation RLS (politiques), session/rôles.
- [ ] Vérification `npm run lint && npm run typecheck && npm test` + commit.

### Jalon 2 — Écoles, années, classes, élèves, import CSV
- [ ] Admin plateforme : créer école, inviter directeur, statut abonnement, fin d'essai.
- [ ] CRUD années/classes ; recherche élèves, filtre classe, création/modification/archivage.
- [ ] Parents (principal + secondaire), consentement WhatsApp.
- [ ] Import CSV : modèle téléchargeable, aperçu ligne par ligne, doublons nom+classe.
- [ ] Tests : normalisation téléphone Bénin, import CSV, doublons.
- [ ] Vérification + commit.

### Jalon 3 — Barème et échéances
- [ ] Frais par classe, génération 1–10 tranches, répartition égale avec reste en fin.
- [ ] Ajustements individuels avec motif obligatoire.
- [ ] Tests : arrondis, montants négatifs, bornes 1 et 10.
- [ ] Vérification + commit.

### Jalon 4 — Paiements et audit
- [ ] Saisie rapide (3 interactions), date par défaut aujourd'hui (Africa/Porto-Novo).
- [ ] Paiements valides/annulés, annulation avec motif, jamais de suppression.
- [ ] Historique par élève + audit_log.
- [ ] Reçu WhatsApp prêt à l'envoi.
- [ ] Tests : imputation ancienne échéance d'abord, sommes, statut annulé.
- [ ] Vérification + commit.

### Jalon 5 — Soldes, statuts, retards, fiche élève
- [ ] Calculs purs : dû, payé, solde, retard, statut textuel.
- [ ] Liste élèves avec filtres classe/statut, tri retard, totaux.
- [ ] Fiche élève : échéancier, paiements, rappels ouverts.
- [ ] Tests : statuts (Soldé / À jour / Partiel / En retard), retards non négatifs.
- [ ] Vérification + commit.

### Jalon 6 — Rappels, modèles, liens WhatsApp
- [ ] Règles par école (3 jours avant, jour J, tous les 7 jours, max 3 retards).
- [ ] 4 modèles avec variables, édition réservée directeur.
- [ ] `MessageProvider` + `WhatsAppLinkProvider` ; `wa.me` encodé ; confirmation « Envoyé ».
- [ ] Consentement manquant -> aucun rappel proposé ; montant nul -> aucun rappel.
- [ ] Mode démo : lien désactivé + message explicite.
- [ ] Tests : règles de rappel, rendu des modèles, filtrage consentement.
- [ ] Vérification + commit.

### Jalon 7 — Tableau de bord et export CSV
- [ ] Totaux attendu/encaissé/reste/retard, nombre d'élèves concernés.
- [ ] Retards par classe, paiements récents, export CSV des retards.
- [ ] Tests : agrégats.
- [ ] Vérification + commit.

### Jalon 8 — Mode démo, finitions, README, déploiement
- [ ] `npm run seed:demo` : école fictive, 3 classes, ~40 élèves, numéros fictifs, bandeau DÉMO.
- [ ] `export:school` / `delete:school`.
- [ ] README, AGENTS.md, DECISIONS.md, .env.example.
- [ ] Vérification finale + commit + résumé.

## Commandes
`npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run seed:demo`.
