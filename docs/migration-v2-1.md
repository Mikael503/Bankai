# Rapport de migration V2.1

- généré le : 2026-11-28T10:33:27.842Z
- mode : DRY-RUN
- migration appliquée : non
- checksum SQL : `aea376b454e001f4cd53363e67abef5eb75be37c41c9075f47562a8ae54597d0`

| Comptage | Valeur |
| --- | ---: |
| Écoles | 1 |
| Années scolaires | 0 |
| Années scolaires courantes | 0 |
| Élèves actifs | 0 |
| Factures V2 | 1 |
| Factures dues | 0 |
| Abonnements V2.1 | 0 |

## Avertissements

- Certaines écoles n’ont pas d’année scolaire courante : le backfill utilisera `ANNEE-A-MIGRER`.
- Aucun paiement ni envoi réel n’est déclenché par ce script.
- Le DDL doit être appliqué dans l’éditeur SQL Supabase avant tout `--apply`.
