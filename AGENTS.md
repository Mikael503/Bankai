# Conventions du projet

## Périmètre
Suivi des frais de scolarité V1 pour écoles privées du Bénin, étendu en V2 par l'envoi automatique WhatsApp, le suivi de livraison, le consentement, les plafonds de coût et les abonnements. Rien hors section 13 du cahier des charges et du plan `PLAN-V2.md`. Interface 100 % française, FCFA entiers, fuseau `Africa/Porto-Novo`.

## Code
- Code, noms de variables, de types et de tables en anglais ; textes visibles par l'utilisateur en français.
- Chemins : `@/` = `src/`.
- Calculs financiers et règles de rappel V1 : fonctions pures dans `src/lib/domain/` ; règles V2 (envoi, idempotence, coûts, abonnements, webhooks) : fonctions pures dans `src/lib/v2/`. Tout est testé dans `tests/`.
- Écritures V1 : Server Actions de `src/lib/server/actions.ts`, validées avec zod, puis `AppRepository.apply`.
- Écritures V2 : point d'entrée unique `submitV2Action` (`src/lib/server/v2-actions.ts`), zod, session, rôle, repository, audit. Aucune écriture V2 directe depuis un composant.
- Aucun paiement supprimé : annulation avec motif et trace dans `audit_log`.
- Aucun secret côté client. Les numéros de téléphone, les corps de message et les secrets ne sont jamais journalisés en clair : utiliser `src/lib/logger.ts` (`redact`, `logStructured`).
- Deux implémentations de `AppRepository` : locale (double de test) et Supabase (production avec RLS). `V2Repository` suit le même choix via `getV2Repository()`, qui pointe toujours sur Supabase hors tests.
- Adaptateurs `mock` par défaut (`PRODUCTION_SENDING=false`) ; aucun envoi réel hors `ALLOWED_TEST_NUMBERS`, aucun paiement réel hors passerelle explicitement configurée.
- Un nouvel objet base de données V2 impose une migration numérotée dans `supabase/migrations/` et la mise à jour de `export_school_data`/`delete_school_data`.

## Commandes
- `npm run dev` — développement
- `npm test` — tests Vitest
- `npm run test:e2e` — tests Playwright + audit axe (après `npm run build` et `npx playwright install chromium`)
- `npm run typecheck` — TypeScript
- `npm run lint` — ESLint CLI
- `npm run build` — build de production

## Avant de livrer
`npm run lint && npm run typecheck && npm test && npm run build` doivent passer. Mettre à jour `PLAN.md`, `PLAN-V2.md`, `README.md`, `RUNBOOK.md` et `DECISIONS.md` si une décision est prise.
