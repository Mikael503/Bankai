# Design — V2 « Suivi des frais de scolarité »

Date : 2026-11-26  
Statut : design validé par l’utilisateur, en attente de relecture du document écrit.

## 1. Contexte réutilisé

La V1 est une application Next.js App Router, TypeScript, Tailwind, Supabase et Vitest pour les écoles privées du Bénin. Elle gère élèves, familles, années, classes, barème, échéances, paiements, soldes, retards et préparation manuelle des rappels WhatsApp.

Le socle réutilisé est :

- `AppRepository` avec `LocalRepository` (démo JSON sans clé) et `SupabaseRepository` (production RLS) ;
- les calculs purs de `src/lib/domain/` : argent, dates, soldes, échéances, rappels, CSV, rapports ;
- les Server Actions zod, l’`audit_log` et l’interdiction de supprimer un paiement ;
- les rôles directeur, secrétariat et admin plateforme, côté serveur et par RLS ;
- l’interface française, mobile-first, en FCFA entiers et dans le fuseau `Africa/Porto-Novo` ;
- `MessageProvider` / `WhatsAppLinkProvider`, qui restent le repli manuel ;
- les migrations `0001_initial.sql`, `0002_rls.sql`, `0003_data_functions.sql` ;
- le mode démo local et les scripts d’export/suppression d’une école.

## 2. Objectifs et hors périmètre

Objectifs : envoyer automatiquement des rappels et reçus WhatsApp transactionnels, suivre leur livraison, gérer le consentement, maîtriser les coûts, facturer les abonnements des écoles et documenter l’exploitation.

Hors périmètre : paiement des frais par les parents, espace parent, application native, mode hors ligne, notes et bulletins, comptabilité avancée, messages promotionnels, discussion temps réel et SMS.

## 3. Architecture retenue

Architecture A — extension du socle V1, validée par l’utilisateur. Aucun service payant supplémentaire. Le planificateur est déclenché par un cron Vercel, également validé.

Les nouveaux domaines purs sont ajoutés dans `src/lib/domain/` : `sendingPolicy`, `outbox`, `delivery`, `cost`, `subscription`, `webhookSignature`, `rateLimit`. Les règles restent testables sans réseau ni base.

Deux interfaces isolent les services externes :

- `WhatsAppGateway` : `MockWhatsAppGateway` par défaut, `HttpWhatsAppGateway` désactivé tant que le prestataire n’est pas renseigné ;
- `PaymentGateway` : `MockPaymentGateway` par défaut, `HttpPaymentGateway` désactivé tant que la passerelle n’est pas renseignée.

`MessageProvider` de la V1 n’est pas remplacé : il reste le lien `wa.me` manuel, disponible même quand l’envoi automatique est coupé.

## 4. Configuration et valeurs par défaut

Aucune valeur de prestation, de passerelle, de prix ou de plafond n’a été fournie. Les adaptateurs `mock` sont donc utilisés et signalés dans le README.

Variables ajoutées à `.env.example`, sans secret :

```dotenv
PRODUCTION_SENDING=false
ALLOWED_TEST_NUMBERS=
WHATSAPP_ADAPTER=mock
WHATSAPP_PROVIDER_NAME=
WHATSAPP_API_URL=
WHATSAPP_API_TOKEN=
WHATSAPP_FROM_NUMBER=
WHATSAPP_WEBHOOK_SECRET=
PAYMENT_GATEWAY=mock
PAYMENT_GATEWAY_NAME=
PAYMENT_API_URL=
PAYMENT_API_KEY=
PAYMENT_WEBHOOK_SECRET=
CRON_SECRET=
PRIX_ABONNEMENT_MENSUEL_XOF=0
TARIF_PAR_MESSAGE_XOF=0
PLAFOND_MESSAGES_PAR_ECOLE_PAR_MOIS=100
DAILY_MESSAGE_CAP=20
GRACE_DAYS=7
RETENTION_EVENTS_DAYS=90
RETENTION_CONSENT_MONTHS=24
RATE_LIMIT_WINDOW_SECONDS=60
RATE_LIMIT_MAX_REQUESTS=30
```

Les montants à zéro sont affichés « non tarifé » dans l’interface. `ALLOWED_TEST_NUMBERS` vide interdit tout envoi réel, même si `PRODUCTION_SENDING` passe à `true`. Les secrets ne sont jamais exposés côté client et ne sont pas journalisés.

## 5. Modèle de données

Migration `supabase/migrations/0004_v2.sql`. Toutes les tables métier ont `id`, `created_at` et `school_id`, avec RLS par école. `platform_settings` et `rate_limit_hits` n’ont pas de `school_id` et sont accessibles uniquement au service serveur.

- `school_messaging_settings` : `auto_enabled` (faux par défaut), `send_hour` (8), `quiet_hours_start` (20), `quiet_hours_end` (7), `daily_cap`, `monthly_cap` ;
- `message_templates` : `rule_key`, `provider_template_name`, `language`, `variables` ordonnées, `approval_status` (`pending` par défaut) ;
- `outbox_messages` : références élève/parent/échéance, `rule_key`, `idempotency_key` unique, `scheduled_for`, `status`, `provider_message_id`, `attempts`, `last_error_code`, `cost_estimate_xof` ;
- `message_events` : `outbox_message_id`, `event_type`, `raw_payload` masqué, `received_at`, `provider_event_id` unique ;
- `inbound_messages` : `guardian_id`, `body`, `received_at`, `is_opt_out` ;
- `consent_events` : `guardian_id`, `action`, `source`, `recorded_by` ;
- `subscription_invoices` : `period_start`, `period_end`, `amount_xof`, `status`, `gateway_reference`, `paid_at` ;
- `gateway_events` : `invoice_id`, `event_type`, `raw_payload` masqué, `received_at`, `processed`, `provider_event_id` unique ;
- `platform_settings` : `global_sending_enabled` (faux par défaut), `message_rate_xof` ;
- `rate_limit_hits` : `key_hash`, `window_start`, `count`, utilisée par les routes publiques sans stocker d’IP en clair.

Les tables V1 `schools`, `guardians` et `audit_log` sont étendues uniquement par les champs nécessaires : statut d’abonnement enrichi, compteur de consentement et nouveaux types d’actions d’audit. Les fonctions `export_school_data` et `delete_school_data` sont mises à jour pour inclure les nouvelles tables.

## 6. Sécurité des envois

Un envoi n’est tenté que si **toutes** les conditions sont vraies :

1. `PRODUCTION_SENDING=true` ou numéro présent dans `ALLOWED_TEST_NUMBERS` ;
2. interrupteur global `global_sending_enabled=true` ;
3. interrupteur école `auto_enabled=true` ;
4. consentement WhatsApp enregistré et non retiré ;
5. montant restant dû strictement positif ;
6. modèle de message approuvé pour la règle ;
7. heure locale `Africa/Porto-Novo` hors de la plage calme 20 h–7 h, configurable ;
8. plafonds journalier et mensuel non atteints ;
9. clé d’idempotence absente de l’outbox.

La clé d’idempotence est composée de `(school_id, student_id, installment_id, rule_key, date)`. L’insertion dans l’outbox utilise `ON CONFLICT DO NOTHING`. Un même message ne peut donc jamais être envoyé deux fois, même si le cron tourne deux fois.

En cas de doute, le message n’est pas envoyé : il passe dans la file des erreurs visibles avec une raison en français.

## 7. Planificateur et file d’envoi

Le cron Vercel Hobby est quotidien, vers 07:00 UTC, soit 8 h à Porto-Novo, avec une fenêtre de jitter dans l’heure. Il appelle `/api/cron/daily` avec `CRON_SECRET`.

Le planificateur a deux phases :

- **aperçu** : fonction pure qui calcule les candidats du lendemain sans écrire ni envoyer ;
- **discharge** : inscription dans `outbox_messages` puis envoi des messages `scheduled` échus, avec nouvelle vérification des règles juste avant l’appel au prestataire.

L’écran « Aperçu des envois de demain » affiche ces candidats. La secrétaire peut annuler un message ou tous les messages avant le passage ; l’annulation met le statut `cancelled` et ajoute une entrée d’audit.

Limite documentée : avec le cron quotidien Hobby, un `send_hour` personnalisé autre que 8 h est traité au prochain passage quotidien. Le champ est conservé pour une future fréquence horaire sur un plan supérieur.

## 8. Livraison et nouvelles tentatives

Le prestataire envoie des événements `sent`, `delivered`, `read`, `failed` vers `/api/webhooks/whatsapp`. La signature HMAC-SHA256 est vérifiée sur le corps brut, avec horodatage toléré sur 5 minutes et comparaison constante. Un `provider_event_id` déjà reçu est ignoré.

Les événements sont enregistrés dans `message_events`, sans numéro ni contenu en clair. Les erreurs temporaires déclenchent au maximum 3 nouvelles tentatives avec attente croissante. Les erreurs définitives (numéro invalide, pas de WhatsApp, consentement retiré) ne sont jamais retentées.

L’écran « Messages » affiche statut, filtres, raison en français et action proposée : corriger le numéro ou utiliser le lien manuel.

## 9. Consentement et messages entrants

`consent_events` est la source de vérité. Les messages entrants sont enregistrés dans `inbound_messages` et affichés sur la fiche élève, sans interface de discussion.

Les mots `STOP`, `ARRET`, `ARRÊT`, `DESABONNER`, en majuscules ou minuscules, retirent immédiatement le consentement et déclenchent un message de confirmation. Un parent désabonné ne reçoit plus aucun rappel, y compris manuel, sans nouveau consentement enregistré.

Un modèle de formulaire de consentement imprimable est fourni dans l’application.

## 10. Coûts et plafonds

Un compteur par école et par mois alimente `cost_estimate_xof = messages × message_rate_xof`. Une alerte est affichée au directeur à 80 % du plafond, une alerte et l’arrêt automatique à 100 %. Le tableau de bord administrateur affiche messages envoyés, échoués et coût estimé par école et par mois, avec export CSV.

## 11. Abonnements

Statuts : `trial`, `active`, `past_due`, `suspended`. Transitions :

- `trial → active` au premier paiement réussi ;
- `active → past_due` après la date de fin de période ;
- `past_due → suspended` après `GRACE_DAYS` (7 par défaut).

Un compte suspendu passe en lecture seule : aucune donnée n’est supprimée, toutes les écritures métier sont refusées et l’envoi automatique est coupé. Les factures sont générées par l’administrateur ; l’écran « Mon abonnement » affiche statut, prochaine échéance et historique, avec bouton de paiement via la passerelle mockée.

Le webhook `/api/webhooks/payment` vérifie sa signature, est idempotent sur `provider_event_id`, marque la facture payée et prolonge la période. Les événements sont conservés dans `gateway_events`.

## 12. Durcissement et conservation

Les journaux sont structurés, sans numéro de téléphone en clair ni corps de message. Les numéros sont masqués et les charges utiles de webhooks sont réduites aux champs nécessaires avant stockage.

L’action de connexion de la page `/connexion` et les routes publiques `/api/webhooks/whatsapp` et `/api/webhooks/payment` sont protégées par une limite fixe par fenêtre, stockée sous forme de clé hachée dans `rate_limit_hits`.

Conservation proposée : 90 jours pour `inbound_messages` et `message_events`, 24 mois pour `consent_events` après le dernier consentement. Une purge automatique est documentée dans le RUNBOOK et implémentée par une fonction SQL appelée par le cron quotidien.

## 13. Tests

Tests unitaires Vitest : idempotence du planificateur avec double exécution, heures calmes, plafonds journalier/mensuel, consentement et désabonnement, calcul du coût, signatures de webhooks, transitions d’abonnement, adaptateurs mock.

Test de bout en bout : règle de rappel → aperçu → outbox → mock → événement de livraison → écran. Aucun réseau réel n’est utilisé.

Vérification avant chaque commit de jalon : `npm run lint`, `npm run typecheck`, `npm test`, puis `npm run build` au jalon final.

## 14. Livrables documentaires

- `PLAN-V2.md` avec 7 jalons ;
- mise à jour de `README.md`, `AGENTS.md`, `DECISIONS.md` et `.env.example` ;
- `RUNBOOK.md` : couper tous les envois, panne du prestataire, relancer un envoi, restaurer une sauvegarde, exporter ou supprimer une école ;
- `docs/whatsapp-templates.md` : quatre modèles transactionnels et variables, prêts à soumettre à Meta ;
- `vercel.json` : cron quotidien protégé.

## 15. Points à vérifier avant production

Approbation des modèles par Meta, réalité des consentements des parents, coût réel par message, tarif d’abonnement, plafonds adaptés au volume des écoles, signature et rotation des secrets prestataires, règles de protection des données et durée de conservation.
