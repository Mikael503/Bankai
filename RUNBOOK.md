# Runbook — exploitation de la V2

Opérations courantes du suivi des frais de scolarité. Aucune manipulation ci-dessous ne supprime de paiement ni d'élève. En production, les écritures d'administration sont tracées dans `audit_log`.

## Couper tous les envois en une minute

1. Connectez-vous comme **administrateur de la plateforme**, ouvrez `/admin/couts` et désactivez « Envoi automatique sur la plateforme ». Le bouton enregistre immédiatement l'arrêt et l'audit `platform.sending.disable`. Le cron vérifie cet interrupteur avant chaque envoi : aucun nouveau message ne part.
2. Pour une coupure qui ne dépend pas de l'interface (ou en complément), positionnez `PRODUCTION_SENDING=false` **et** laissez `ALLOWED_TEST_NUMBERS=` vide dans les variables Vercel, puis redeployez. Aucun adaptateur HTTP ne peut alors envoyer.
3. Dernier recours : désactivez le cron `daily` dans Vercel. Les messages déjà transmis au prestataire ne peuvent pas être rappelés ; seuls les envois futurs sont arrêtés.
4. Pour une seule école, l'administrateur peut positionner l'interrupteur propre à l'école :

```sql
update school_messaging_settings set auto_enabled = false where school_id = 'UUID_DE_L_ECOLE';
```

Vérification : la page `/messages` affiche alors « Envoi automatique désactivé sur la plateforme » ou « Envoi automatique désactivé pour l'école » selon le cas. Le lien WhatsApp manuel de `/rappels` reste disponible.

## Prestataire en panne

1. Sur `/messages`, filtrez sur « Échec ». Une erreur `temporary` (5xx, réseau, prestataire indisponible) reprogramme automatiquement la tentative à +5 min, +30 min puis +180 min, trois tentatives maximum. Une erreur `invalid_number`, `no_whatsapp` ou `provider_error` est définitive : le message passe en échec sans nouvelle tentative.
2. Le cron Vercel passe une fois par jour à 07:00 UTC. Une relance prévue à +5, +30 ou +180 min n'est donc traitée qu'au passage suivant : déclenchez le cron manuellement (voir ci-dessous) si vous ne voulez pas attendre.
3. Si la panne dépasse trois tentatives, corrigez la cause côté prestataire puis créez un nouvel envoi via `/rappels` (le lien manuel fonctionne sans prestataire) ou laissez le planificateur recréer une clé d'idempotence pour la date civile suivante. La clé `(école, élève, échéance, règle, date)` empêche tout doublon le même jour.
4. Aucune alerte n'est envoyée aux parents : les journaux applicatifs structurés (`v2.message.*`, `v2.gateway.*`) contiennent les codes d'erreur, jamais de numéro ni de texte de message.

## Relancer un envoi

1. Vérifiez que l'envoi n'est pas déjà « Envoyé » sur `/messages` et que le consentement est toujours valable sur `/consentements`.
2. Depuis `/envois/apercu`, annulez les messages planifiés concernés s'ils ne doivent plus partir, puis relancez manuellement le planificateur :

```bash
curl -X GET "https://VOTRE-DOMAINE/api/cron/daily" \
  -H "Authorization: Bearer $CRON_SECRET"
```

3. L'appel est idempotent : il reconstruit les candidats manquants, purge les données expirées puis décharge la file. La réponse JSON indique `planned`, `dispatched` et `purged`. Une exécution en doublon n'envoie pas deux fois le même message.
4. En mode démo local, le même appel fonctionne avec le serveur de développement et l'adaptateur `mock` : aucun réseau n'est utilisé. Le planificateur n'envoie rien hors `PRODUCTION_SENDING=true` ou numéro listé dans `ALLOWED_TEST_NUMBERS`.

## Restaurer une sauvegarde

1. **Démo locale** : arrêtez le serveur, recopiez le fichier `data/demo-store.json` sauvegardé, puis relancez `npm run dev`. `npm run seed:demo` écrase ce fichier : ne l'utilisez pas pendant une restauration.
2. **Production Supabase** : utilisez la restauration « point dans le temps » (PITR) du projet ou importez un dump `pg_dump` dans un nouveau projet, puis vérifiez les tables V2 (`outbox_messages`, `message_events`, `consent_events`, `subscription_invoices`).
3. Appliquez toutes les migrations dans l'ordre après la restauration : `0001_initial.sql`, `0002_rls.sql`, `0003_data_functions.sql`, `0004_v2.sql`, `0005_retention.sql`, `0006_grants.sql`.
4. Vérifiez que les secrets (CRON_SECRET, webhooks, service_role) sont ceux attendus, que l'interrupteur général reste désactivé, puis testez un envoi avec un seul numéro de `ALLOWED_TEST_NUMBERS` avant toute reprise.
5. La purge quotidienne conserve 90 jours de messages/événements et 24 mois de consentements (variables `RETENTION_EVENTS_DAYS`, `RETENTION_CONSENT_MONTHS`). Une restauration plus ancienne peut donc faire réapparaître des événements déjà purgés.

## Exporter ou supprimer une école

1. Démo locale :

```bash
npm run export:school -- ID_DE_L_ECOLE
npm run delete:school -- ID_DE_L_ECOLE
```

2. Production Supabase (réservé aux administrateurs de la plateforme) :

```sql
select public.export_school_data('UUID_DE_L_ECOLE');
select public.delete_school_data('UUID_DE_L_ECOLE');
```

3. L'export inclut les données V1 et V2 : modèles, file d'envoi, événements, messages reçus, consentements, factures et événements passerelle. La suppression retire toutes ces lignes ainsi que les paiements et l'audit de l'école. Aucune suppression de paiement isolée n'est possible dans l'application.
4. Avant une suppression définitive, conservez l'export JSON et confirmez que l'école n'a plus d'envoi planifié ni de facture due.

## Abonnement annuel V2.1

1. **Vérifier le statut et la facture** : connectez-vous comme directeur, ouvrez `/abonnement`. La page affiche le statut (`Essai`, `Actif`, `À renouveler`, `En retard`, `Suspendu`), l'année scolaire, l'effectif facturé, le prix unitaire figé et le montant annuel. `En retard` conserve l'accès complet et les envois ; `Suspendu` passe en lecture seule jusqu'au paiement. Le cron quotidien dérive ces statuts et crée au plus une facture par année scolaire. Le bouton de paiement disparaît dès que l'année est soldée : aucun second checkout ni écrasement de la référence passerelle n'est possible.

2. **Demander un remboursement manuel sous 30 jours** : sur `/abonnement`, vérifiez la mention « Remboursement possible jusqu'au … ». Actionnez la demande de remboursement : elle est refusée au-delà du délai, enregistre `billing.refund.requested` dans `audit_log` et ne déclenche aucun virement automatique. Traitez le remboursement manuellement auprès de la passerelle, puis marquez `refunded_at` dans `subscription_invoices` une fois le virement effectué.

3. **Définir une exception par école** : connectez-vous comme administrateur plateforme, ouvrez `/admin/abonnements`. Le tableau du haut permet de vérifier le statut et les montants de chaque école. Saisissez ensuite les valeurs spécifiques (prix unitaire, taille de tranche, plancher) et surtout le **motif d'au moins 10 caractères**, puis enregistrez. La ligne est tracée dans `audit_log` avec l'action `billing.school_override.set`, l'auteur et l'état avant/après. Laissez un champ vide pour conserver le paramétrage plateforme.

4. **Ne pas facturer de supplément en cours d'année** : l'alerte « Votre effectif dépasse de plus de 20 % la tranche facturée » n'est qu'informative. Le prix et l'effectif facturés restent figés sur la facture de l'année scolaire, même si l'effectif réel augmente. Le nouveau tarif ne s'applique qu'à la facture de renouvellement.

5. **Migration** : avant toute application sur des données réelles, exécutez `node scripts/migrate-v2-1.mjs --dry-run` et relisez `docs/migration-v2-1.md`. Le rapport indique désormais le nombre d'écoles ayant plusieurs factures non annulées et la présence de la colonne `is_annual` : l'index d'unicité V2.1 ne couvre que les factures annuelles (`is_annual = true`), donc l'historique mensuel V2 reste intact. Après application du DDL `0007_v2_1.sql` dans l'éditeur SQL, le backfill est appelable avec la clé `service_role` (plus aucun contrôle `auth.uid()` interne). L'option `--apply` est **interdite sans feu vert explicite** et nécessite `MIGRATION_V2_1_CONFIRM=APPLIQUER` ; elle n'est jamais utilisée pendant le développement. Aucun paiement réel ni envoi WhatsApp réel n'est déclenché par cette procédure.
