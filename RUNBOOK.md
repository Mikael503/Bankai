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

1. Vérifiez que l'envoi n'est pas déjà « Envoyé » sur `/messages` et que le parent n'est pas désinscrit sur `/consentements`.
2. Depuis `/envois/apercu`, annulez les messages planifiés concernés s'ils ne doivent plus partir, puis relancez manuellement le planificateur :

```bash
curl -X GET "https://VOTRE-DOMAINE/api/cron/daily" \
  -H "Authorization: Bearer $CRON_SECRET"
```

3. L'appel est idempotent : il reconstruit les candidats manquants, purge les données expirées puis décharge la file. La réponse JSON indique `planned`, `dispatched` et `purged`. Une exécution en doublon n'envoie pas deux fois le même message.
4. En développement, le même appel utilise l'adaptateur `mock` : aucun réseau n'est utilisé. Le planificateur n'envoie rien hors `PRODUCTION_SENDING=true` ou numéro listé dans `ALLOWED_TEST_NUMBERS`.

## Restaurer une sauvegarde

1. **Production Supabase** : utilisez la restauration « point dans le temps » (PITR) du projet ou importez un dump `pg_dump` dans un nouveau projet, puis vérifiez les tables V2 (`outbox_messages`, `message_events`, `consent_events`, `subscription_invoices`).
2. Appliquez toutes les migrations dans l'ordre après la restauration : `0001_initial.sql`, `0002_rls.sql`, `0003_data_functions.sql`, `0004_v2.sql`, `0005_retention.sql`, `0006_grants.sql`, `0007_v2_1.sql`, `0008_licence.sql`, `0009_recus.sql`, `0010_parent_access.sql`, `0011_whatsapp_no_optin.sql`.
3. Vérifiez que les secrets (CRON_SECRET, webhooks, service_role) sont ceux attendus, que l'interrupteur général reste désactivé, puis testez un envoi avec un seul numéro de `ALLOWED_TEST_NUMBERS` avant toute reprise.
4. La purge quotidienne conserve 90 jours de messages/événements et 24 mois d'événements de consentement/désinscription (variables `RETENTION_EVENTS_DAYS`, `RETENTION_CONSENT_MONTHS`). Une restauration plus ancienne peut donc faire réapparaître des événements déjà purgés.

## Exporter ou supprimer une école

1. Production Supabase (réservé aux administrateurs de la plateforme) :

```sql
select public.export_school_data('UUID_DE_L_ECOLE');
select public.delete_school_data('UUID_DE_L_ECOLE');
```

3. L'export inclut les données V1 et V2 : modèles, file d'envoi, événements, messages reçus, événements de consentement/désinscription, factures, événements passerelle et `email_log`. La suppression retire toutes ces lignes ainsi que les paiements et l'audit de l'école. Aucune suppression de paiement isolée n'est possible dans l'application.
4. Avant une suppression définitive, conservez l'export JSON et confirmez que l'école n'a plus d'envoi planifié ni de facture due.

## Abonnement annuel V2.1

1. **Vérifier le statut et la facture** : connectez-vous comme directeur, ouvrez `/abonnement`. La page affiche le statut (`Essai`, `Actif`, `À renouveler`, `En retard`, `Suspendu`), l'année scolaire, l'effectif facturé, le prix unitaire figé et le montant annuel. `En retard` conserve l'accès complet et les envois ; `Suspendu` passe en lecture seule jusqu'au paiement. Le cron quotidien dérive ces statuts et crée au plus une facture par année scolaire. Le bouton de paiement disparaît dès que l'année est soldée : aucun second checkout ni écrasement de la référence passerelle n'est possible.

2. **Demander un remboursement manuel sous 30 jours** : sur `/abonnement`, vérifiez la mention « Remboursement possible jusqu'au … ». Actionnez la demande de remboursement : elle est refusée au-delà du délai, enregistre `billing.refund.requested` dans `audit_log` et ne déclenche aucun virement automatique. Traitez le remboursement manuellement auprès de la passerelle, puis marquez `refunded_at` dans `subscription_invoices` une fois le virement effectué.

3. **Modifier le tarif de la licence** : connectez-vous comme administrateur plateforme, ouvrez `/admin/abonnements`. Le tableau permet de vérifier le statut et les montants de chaque école. Le tarif actif (licence unique et maintenance annuelle) se modifie uniquement via le formulaire « Tarification et licence » : l'enregistrement crée une nouvelle version du plan (`price_plans`) et une ligne d'audit, sans réécrire les factures déjà émises. Les anciennes exceptions par école (prix unitaire, taille de tranche, plancher) et les paramètres annuels par effectif sont conservés à titre historique, en lecture seule, sans effet sur les nouvelles factures ni possibilité de modification.

4. **Ne pas facturer de supplément en cours d'année** : l'alerte « Votre effectif dépasse de plus de 20 % la tranche facturée » n'est qu'informative. Le prix et l'effectif facturés restent figés sur la facture de l'année scolaire, même si l'effectif réel augmente. Le nouveau tarif ne s'applique qu'à la facture de renouvellement.

5. **Migration** : avant toute application sur des données réelles, exécutez `node scripts/migrate-v2-1.mjs --dry-run` et relisez `docs/migration-v2-1.md`. Le rapport indique désormais le nombre d'écoles ayant plusieurs factures non annulées et la présence de la colonne `is_annual` : l'index d'unicité V2.1 ne couvre que les factures annuelles (`is_annual = true`), donc l'historique mensuel V2 reste intact. Après application du DDL `0007_v2_1.sql` dans l'éditeur SQL, le backfill est appelable avec la clé `service_role` (plus aucun contrôle `auth.uid()` interne). L'option `--apply` est **interdite sans feu vert explicite** et nécessite `MIGRATION_V2_1_CONFIRM=APPLIQUER` ; elle n'est jamais utilisée pendant le développement. Aucun paiement réel ni envoi WhatsApp réel n'est déclenché par cette procédure.

## Paiement FedaPay (Sandbox puis live)

1. **Variables Vercel (Production)** : `PAYMENT_GATEWAY=fedapay`, `PAYMENT_API_URL` (Sandbox `https://sandbox-api.fedapay.com/v1` ou live `https://api.fedapay.com/v1`), `PAYMENT_API_KEY` (clé secrète de l'application FedaPay, scope Transactions), `PAYMENT_WEBHOOK_SECRET` (secret du webhook FedaPay) et `APP_URL=https://schoolhub-bj.vercel.app`. Ne jamais mélanger une clé Sandbox avec l'URL live (ou inversement). Sans `PAYMENT_API_KEY` ou `PAYMENT_WEBHOOK_SECRET`, le checkout échoue proprement ou le webhook répond 401.

2. **Webhook FedaPay** : dans le dashboard FedaPay, l'URL est `https://schoolhub-bj.vercel.app/api/webhooks/payment`, événements « Tous les événements », `ssl_verify=true`. La route vérifie l'en-tête `X-FEDAPAY-SIGNATURE` au format `t=<horodatage>,s=<hmac_sha256>` sur le corps brut (tolérance 300 s), puis répond 200 sans effet pour les événements non liés. Secret compromis ou clé tournée : régénérer la clé dans FedaPay, mettre à jour `PAYMENT_WEBHOOK_SECRET` dans Vercel, redéployer immédiatement ; ne jamais l'afficher ni le journaliser.

3. **Recette Sandbox** : ouvrir `/abonnement` avec un compte directeur d'une école de test, cliquer sur le paiement, vérifier la redirection vers le lien FedaPay Sandbox, régler avec les moyens de test (`Momo Test` : numéros `64000001` ou `66000001` pour un succès, tout autre numéro pour un échec), puis contrôler : retour sur `/abonnement?paid=1&status=approved`, licence active, facture `paid`, `provider_event_id = fedapay:<référence>` dans `gateway_events`, ligne `subscription.invoice.paid` dans `audit_log`. Le retour FedaPay ajoute `status=pending` (et `close=true`) en cas de fermeture/annulation : la page affiche alors que la facture reste à régler. Rejouer le même événement ou renvoyer le webhook depuis FedaPay : réponse 200 avec `duplicate: true`, aucun second audit. Un montant différent de la facture est ignoré (`ignored: true`) ; un événement `transaction.declined` est tracé sans changer le statut. Une facture déjà payée n'est jamais recréditée par une seconde transaction. En Sandbox, le client règle 104 167 FCFA pour une facture de 100 000 FCFA (frais de 4 167 FCFA ajoutés), mais `entity.amount` reste 100 000 : le contrôle porte sur ce montant. **Recette validée en production le 21 décembre 2026** (école de test supprimée depuis) ; le dashboard webhook FedaPay peut afficher « 0 résultats » dans ses logs alors que les livraisons arrivent bien (vérifié via `gateway_events`, `audit_log` et les tests signés).

4. **Passage en live** : uniquement après validation du compte FedaPay et feu vert explicite. Remplacer l'URL, la clé API et le secret webhook par ceux du compte live, créer le webhook live sur la même URL, mettre à jour Vercel et redéployer, puis refaire un petit paiement réel de contrôle avant d'ouvrir les abonnements aux écoles. Les transactions de test Sandbox restent dans le dashboard Sandbox.

5. **Incident / webhook manqué** : vérifier d'abord les logs du webhook dans FedaPay puis `gateway_events` et `audit_log` dans Supabase. Le renvoi d'un événement est sûr (idempotent). Ne jamais modifier une facture à la main pour la marquer payée sans avoir vérifié l'encaissement réel ; en cas de double paiement, traiter le remboursement manuellement conformément à la procédure d'abonnement.

## Relances WhatsApp sans accord préalable

1. **Appliquer la migration** : coller `supabase/migrations/0011_whatsapp_no_optin.sql` dans l'éditeur SQL Supabase après `0010_parent_access.sql`. Elle réactive les responsables existants qui n'ont jamais refusé (`whatsapp_consent = true`) et met `true` comme valeur par défaut ; un responsable ayant un événement `withdrawn` reste désinscrit.
2. **Fonctionnement** : un numéro valide suffit pour recevoir les relances et reçus ; plus aucune case d'accord n'est demandée dans la fiche élève. L'écran `/consentements` devient « Désinscriptions » : il liste les parents désinscrits et permet de les réactiver sur demande.
3. **Refus** : `STOP`, `ARRET` ou `DESABONNER` reçu par webhook désinscrit immédiatement le parent et annule ses messages planifiés. Un parent peut aussi demander sa désinscription à l'école.

## WhatsApp réel — Meta Cloud API

1. **Application Meta** : portefeuille « Scoolhub » (`1080587148396916`), application « Schoolhub » (`1822628260051963`), cas d'utilisation « Tisser des liens avec votre clientèle via WhatsApp », compte WhatsApp Business « Test Messaging Account » (`2149964468973708`), numéro de test Phone Number ID `1449744018229562`. L'application « Schoolhub » de l'ancien portefeuille (`1049746614054692`, Facebook Login for Business) n'est pas utilisable pour WhatsApp.
2. **Modèles** : les quatre modèles `rappel_avant_echeance_fr_v1`, `rappel_jour_echeance_fr_v1`, `rappel_retard_fr_v1`, `recu_paiement_fr_v1` sont soumis en catégorie `UTILITY`, langue `fr` (voir `docs/whatsapp-templates.md`). Vérifiez leur statut (`APPROVED`) avant d'activer les envois automatiques réels : un message sans modèle approuvé est bloqué par la politique d'envoi.
3. **Variables Vercel** : `PRODUCTION_SENDING=true`, `WHATSAPP_ADAPTER=meta`, `WHATSAPP_API_TOKEN` (jeton durable via un utilisateur système Meta ou jeton long), `WHATSAPP_PHONE_NUMBER_ID=1449744018229562`, `WHATSAPP_WEBHOOK_SECRET` (App Secret Meta), `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (valeur aléatoire choisie), `WHATSAPP_TEMPLATE_LANGUAGE=fr` et `ALLOWED_TEST_NUMBERS` limité aux numéros de test autorisés. `WHATSAPP_API_URL` peut rester vide (`https://graph.facebook.com` par défaut).
4. **Webhook Meta (URL unique)** : dans l'application Meta, l'URL de rappel est `https://schoolhub-bj.vercel.app/api/webhooks/whatsapp` avec le jeton de vérification `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, abonnée au champ `messages`. Cette route unique vérifie le `GET` (`hub.challenge`), reçoit les statuts de livraison signés `X-Hub-Signature-256` (App Secret) et traite aussi les réponses parents (`STOP`, etc.) rattachées au responsable par son numéro. `/api/webhooks/inbound` reste disponible pour les relais `http` et accepte également le format Meta.
5. **Limite Meta connue (destinataires de test)** : Meta refuse actuellement d'ajouter un destinataire de test `+229 01 …` avec `#2655011` (« numéro non associé à un compte WhatsApp Business »). Le 21 décembre 2026, un numéro belge `+32 491 85 46 70` (WhatsApp actif, code OTP reçu) a été refusé avec la même erreur : le blocage est donc côté Meta et non spécifique au `+229`. Le numéro de test `+1 555 633 8601` n'est pas joignable depuis WhatsApp. **Premier envoi réel différé** : garder `PRODUCTION_SENDING=false`, `ALLOWED_TEST_NUMBERS` inchangé, et ne basculer `true` qu'après un numéro de test valide ou un numéro WhatsApp Business réel validé (ou réponse au ticket Meta).
6. **Jeton permanent** : le jeton « Générer un token » du tableau de bord développeur expire en 24 h. Créez un utilisateur système dans Meta Business Settings avec accès au compte WhatsApp, puis générez son jeton ; ne le collez jamais dans un ticket, un écran ou `audit_log`, uniquement dans les variables d'environnement.

## Licence unique, essai et purge V2.2

1. **Appliquer la migration** : `supabase/migrations/0008_licence.sql` est additive (tables `price_plans` et `email_log`, colonnes de licence/conservation sur `schools`, index d'unicité e-mail/WhatsApp, trigger de confirmation, trigger outbox). Elle se colle dans l'éditeur SQL Supabase **après** `0007_v2_1.sql` et après le dry-run habituel. Elle ne supprime ni ne réécrit aucune facture existante.

2. **Configurer Brevo (une seule fois)** : suivez `docs/email.md`. Renseignez dans le dashboard Supabase (Authentication → SMTP) l'hôte `smtp-relay.brevo.com`, le port, l'identifiant et la clé SMTP Brevo, puis les variables serveur `BREVO_API_KEY`, `EMAIL_FROM` et `APP_URL` dans Vercel. Tant que `BREVO_API_KEY` est vide, les e-mails applicatifs restent en `mock` (journalisés, jamais envoyés).

3. **Vérifier l'essai d'une école** : à l'inscription, le compte n'est pas connectable tant que l'e-mail n'est pas confirmé. À la confirmation, le trigger fixe `trial_ends_at = confirmation + 30 jours`. Sur `/rappels`, une école en essai voit « Les relances WhatsApp sont disponibles après la souscription. » ; l'outbox est refusée côté serveur et côté base.

4. **Cycle d'essai** : le cron `GET /api/cron/daily` exécute `runTrialLifecycle` avant la planification. À la fin de l'essai, l'école passe en lecture seule (`suspended`) ; les e-mails J30 et J53 partent une seule fois (idempotence `email_log`), et l'école est marquée `deletion_marked_at` au jour 46. **Le cron ne supprime jamais rien.**

5. **Purger une école inactive** (geste humain explicite) :

```bash
node scripts/purge-schools.mjs            # dry-run : liste les écoles concernées, n'écrit rien
PURGE_AUTOMATIQUE=true node scripts/purge-schools.mjs --apply   # suppression réelle
```

La purge cible uniquement les écoles dont l'essai est terminé depuis ≥ `DONNEES_CONSERVEES_JOURS_APRES_ESSAI` (60 par défaut) et qui n'ont **jamais** réglé leur licence. Une école ayant payé n'est jamais supprimée. Chaque suppression appelle `delete_school_data`, supprime les comptes Auth associés et écrit `school.purge` dans `audit_log`.

6. **Suivre les e-mails** : la table `email_log` (unique par école et par type) liste les six e-mails applicatifs et leur statut. Un e-mail déjà envoyé n'est jamais renvoyé.

7. **Recette e-mail réelle (22 décembre 2026)** : les six modèles (`welcome`, `trial_reminder_7`, `trial_reminder_1`, `trial_ended`, `deletion_warning_30`, `deletion_warning_7`) ont été envoyés via l'API Brevo vers le compte de test et sont tous `delivered` dans Brevo, avec l'expéditeur `SchoolHub`. En cas de doute, vérifier dans Brevo → **Statistiques → Journal des événements transactionnels** (destinataire, sujet, statut `delivered`) sans exposer la clé API.

## Mentions légales, prix et pages publiques

1. **Compléter l'identité de l'éditeur** : `src/lib/legal.ts` contient les seules valeurs à renseigner (nom, adresse, IFU, RCCM, téléphone, e-mail, ville de juridiction, adresse de Supabase, prestataire de paiement). Tant qu'un `[À COMPLÉTER …]` subsiste, la page publique l'affiche : c'est volontaire, ne pas le remplacer par une valeur inventée.

2. **Changer un prix** : modifier `LICENCE_DEFAULTS` (`src/lib/v2/licence.ts`) ou `ANNUAL_DEFAULTS`, puis `prices` dans `src/lib/legal.ts`. `tests/legal.test.ts` échoue tant que les deux ne concordent pas : c'est la garde contre une CGV qui annonce un ancien tarif.

3. **Vérifier les pages publiques** : `/mentions-legales`, `/conditions-generales-de-vente`, `/conditions-utilisation`, `/politique-confidentialite`, `/contact` doivent répondre 200 sans session, et le pied de page doit apparaître sur chaque écran connecté.

4. **Contrôler l'indexation** : `GET /robots.txt`, `GET /sitemap.xml` et `GET /llms.txt` doivent citer le domaine de `APP_URL` (et non `localhost`) en production. Les espaces de gestion restent en `Disallow`.

5. **Après une évolution des sous-traitants** (hébergeur, e-mail, WhatsApp, paiement) : mettre à jour `processors` et `hosting` dans `src/lib/legal.ts`, la section « Transferts hors du Bénin » de la politique de confidentialité, puis la date `LEGAL_UPDATED_AT`.

## Espace parent

1. **Appliquer la migration** : coller `supabase/migrations/0010_parent_access.sql` dans l'éditeur SQL Supabase **après** `0009_recus.sql`. Elle ajoute la table `parent_access` (RLS fermée, grants `service_role` uniquement) et met à jour `export_school_data` (sans `code_hash` ni `code_fingerprint`) et `delete_school_data` (supprime les accès avec l'école).

2. **Configurer le secret de session** : renseigner `PARENT_SESSION_SECRET` (chaîne aléatoire longue, jamais commitée) dans Vercel et en local. Tant que la variable est vide, la génération de code et la connexion répondent « Espace parent indisponible pour le moment. ».

3. **Générer un code** : fiche élève → bloc « Accès parent » → « Générer le code d'accès » (ou « Régénérer »). Le code de 8 caractères est affiché **une seule fois** avec « Copier » et le lien WhatsApp pré-rempli ; il n'entre jamais dans l'outbox. Chaque génération, régénération et révocation écrit `parent_access.generate|regenerate|revoke` dans `audit_log`, sans le code.

4. **Couper un accès** : « Révoquer » coupe la session en cours dès la requête suivante. « Régénérer » invalide l'ancien code et les sessions déjà ouvertes. En cas de force brute : verrouillage 15 minutes après 5 échecs, en plus de la limitation de débit par IP et par numéro.

5. **Vérifier l'indexation** : `/parent` reste hors du `sitemap.xml`, figure en `Disallow` dans `robots.txt` et porte `robots: noindex, nofollow`.

6. **Vérifier la persistance** : un code reste utilisable en essai et en grâce (lecture seule), puis disparaît avec la purge de l'école (`scripts/purge-schools.mjs`).
