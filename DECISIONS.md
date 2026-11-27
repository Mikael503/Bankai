# Décisions

| Sujet | Décision | Raison |
| --- | --- | --- |
| Stack | Next.js App Router, TypeScript, Tailwind, Supabase, zod, Vitest, npm | Stack imposée par le cahier des charges, inchangée. |
| Mode démo | Décision utilisateur : démo 100 % locale, sans clé Supabase | L'application s'essaie immédiatement après `npm install` + `npm run seed:demo`. |
| Stockage démo | Fichier JSON local `data/demo-store.json`, régénéré par `npm run seed:demo` | Une seule couche de données derrière `AppRepository` ; pas de duplicateur de logique métier. Limitée au local (documenté). |
| Contrat de données | `AppRepository.getSnapshot()` + `apply(action)` | Petites écoles V1 : un snapshot par école suffit et simplifie les tests et les deux implémentations. |
| Renouvellement de session Supabase | Non implémenté en V1, reconnexion nécessaire après expiration | Évite d'ajouter `@supabase/ssr` et un middleware, conformément au principe « le plus simple et le moins cher ». |
| Invitation directeur | Profil applicatif créé par l'admin ; compte Auth créé dans Supabase | Pas de service d'e-mail payant en V1. |
| Génération des échéances | Montant total = somme des frais de la classe ; répartition entière égale, reste à la dernière tranche ; dates calculées depuis une première date + intervalle en jours | Conforme à la règle métier et simple à comprendre à l'écran. |
| Régénération des échéances | Remplace les échéances de la classe, conserve les paiements | Évite les doublons ; l'imputation reste basée sur les échéances les plus anciennes. |
| Montant des rappels | Avant/jour J : reste de l'échéance ; retard : solde total restant | Correspond aux modèles fournis (« il reste {montant} FCFA à régler »). |
| Rappels bloqués | Affichés dans une section « Rappels bloqués » avec « consentement manquant » ou « numéro invalide », sans bouton WhatsApp | Conforme à l'exigence : jamais de rappel proposé sans consentement. |
| Numéros béninois | 10 chiffres ; `0[1-9]` + 8 chiffres ou `[24589]` + 9 chiffres ; anciens 8 chiffres convertis avec `01` | Plan national en vigueur depuis le 30/11/2024 (ARCEP Bénin / UIT). Règle configurable et tolérante. |
| Rôles | Directeur = tout ; secrétariat = élèves, paiements, rappels ; admin plateforme = écoles/abonnements | Conforme au cahier des charges. |
| Export/suppression | Scripts locaux + fonctions SQL `security definer` réservées aux admins plateforme | Répond à la demande d'export/suppression sans service externe. |
| Lint | `next lint` avec `eslint-config-next` | Intégré au projet Next.js ; aucune dépendance supplémentaire. |
| Prerendering | `dynamic = "force-dynamic"` sur le layout | Les données dépendent de la session et du fichier local ; évite tout rendu figé au build. |
| Architecture V2 | Extension du socle V1, domaines purs dans `src/lib/v2/`, file `outbox_messages`, cron Vercel | Réutilise les calculs et les deux implémentations de repository sans casser les parcours V1. |
| Envoi par défaut | `PRODUCTION_SENDING=false`, interrupteurs global et par école désactivés, adaptateurs `mock` | Aucun envoi ni paiement réel pendant le développement ; activation explicite et numéros de test limités. |
| Prestataire et passerelle | Noms, URL, jetons, tarif et plafond laissés vides dans `.env.example` | Aucun choix payant n'est imposé ; l'application signale les valeurs « non tarifées » et reste en mock. |
| Idempotence | Clé `(school_id, student_id, installment_id, rule_key, date civile Africa/Porto-Novo)` unique en base | Un passage en double du cron ne crée ni doublon ni second message. |
| Cron | Passage quotidien Vercel à 07:00 UTC, boucle sur toutes les écoles via `listSchoolIds()` | Offre gratuite respectée ; `send_hour` personnalisé traité au passage suivant, documenté comme limite. |
| Heures calmes | 20 h–7 h configurables, heure civile calculée avec un formateur dédié | Conforme aux règles du prestataire et au fuseau métier, sans dépendre de l'UTC serveur. |
| Consentement | Dernier événement enregistré fait foi ; `STOP`/`ARRET`/`DESABONNER` en tokens exacts après normalisation | Évite qu'une phrase comme « Je stoppe… » déclenche un désabonnement par erreur. |
| Webhooks | HMAC-SHA256, horodatage, identifiant d'événement idempotent, journalisation sans numéro ni contenu | Rejeu sans effet et confidentialité des parents. |
| Coûts | Plafonds quotidiens et mensuels par école, alerte 80 %, arrêt 100 % | Maîtrise des dépenses ; la suspension du compte bloque aussi toutes les écritures V2. |
| Abonnement | `trial`/`active`/`past_due`/`suspended`, facture idempotente, paiement mock, délai de grâce configurable | Testable sans réseau ; le compte suspendu reste en lecture seule et aucune donnée n'est perdue. |
| Limitation de débit | Clé IP hachée, fenêtre fixe, `429` au-delà de la limite sur connexion et webhooks | Protection sans conserver d'adresse IP en clair. |
| Conservation | 90 jours pour messages/événements, 24 mois pour consentements, purge quotidienne via `0005_retention.sql` | Limite l'exposition des données personnelles tout en gardant la preuve du consentement. |
| Journaux | `redact` / `logStructured` centralisés | Garantit l'absence de numéros, contenus et secrets dans les journaux applicatifs. |
| Privilèges SQL | Migration `0006_grants.sql` : `SELECT/INSERT/UPDATE/DELETE` sur les tables publiques pour `authenticated` et `service_role` | Certains projets Supabase n'ont pas les privilèges par défaut ; RLS reste la règle d'accès des utilisateurs, la clé de service reste réservée au serveur. |
