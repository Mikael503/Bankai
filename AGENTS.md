# Conventions du projet

## Périmètre
V1 du suivi des frais de scolarité pour écoles privées du Bénin. Rien hors section 13 du cahier des charges. Interface 100 % française, FCFA entiers, fuseau `Africa/Porto-Novo`.

## Code
- Code, noms de variables, de types et de tables en anglais ; textes visibles par l'utilisateur en français.
- Chemins : `@/` = `src/`.
- Calculs financiers et règles de rappel : fonctions pures dans `src/lib/domain/`, testées dans `tests/`.
- Toutes les écritures passent par une Server Action (`src/lib/server/actions.ts`), validée avec zod, puis par `AppRepository.apply`.
- Aucun paiement supprimé : annulation avec motif et trace dans `audit_log`.
- Aucun secret côté client. Les numéros de téléphone ne sont jamais journalisés en clair.
- Deux implémentations de `AppRepository` : locale (démo) et Supabase (production avec RLS).

## Commandes
- `npm run dev` — développement
- `npm test` — tests Vitest
- `npm run typecheck` — TypeScript
- `npm run lint` — ESLint
- `npm run seed:demo` — données de démo locales
- `npm run build` — build de production

## Avant de livrer
`npm run lint && npm run typecheck && npm test && npm run build` doivent passer. Mettre à jour `PLAN.md` et `DECISIONS.md` si une décision est prise.
