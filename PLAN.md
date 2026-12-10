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
