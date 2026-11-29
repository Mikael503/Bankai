# Rapport de migration V2.1

- généré le : 2026-11-29T13:48:38.632Z
- mode : DRY-RUN
- migration appliquée : non
- checksum SQL : `1d2997bc6a7d89d9b18cebcdb9467b719358374ad97793495a045d15fd051d86`

| Comptage | Valeur |
| --- | ---: |
| Écoles | 1 |
| Années scolaires | 0 |
| Années scolaires courantes | 0 |
| Élèves actifs | 0 |
| Factures V2 | 1 |
| Factures dues | 0 |
| Écoles avec plusieurs factures actives | 0 |
| Colonne is_annual | absente (avant DDL) |
| Abonnements V2.1 | 0 |

## Avertissements

- Colonne `is_annual` absente : attendue avant l'application du DDL `0007_v2_1.sql`.
- Certaines écoles n’ont pas d’année scolaire courante : le backfill utilisera `ANNEE-A-MIGRER`.
- Aucun paiement ni envoi réel n’est déclenché par ce script.
- Le DDL doit être appliqué dans l’éditeur SQL Supabase avant tout `--apply`.
