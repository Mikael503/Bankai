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
