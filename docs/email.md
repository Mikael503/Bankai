# Configuration e-mail — Supabase Auth et Brevo

Ce document décrit la configuration manuelle à faire dans le tableau de bord
Supabase et Brevo. Aucun secret ne doit être écrit dans le dépôt.

## 1. Authentifier le domaine d'envoi dans Brevo

1. Se connecter à <https://app.brevo.com>.
2. **Senders & IP → Domains** → ajouter le domaine d'envoi (ex.
   `votredomaine.bj`), puis renseigner les enregistrements DNS demandés
   (SPF, DKIM, et idéalement DMARC).
3. Attendre la vérification du domaine.
4. **Senders & IP → Senders** : créer l'expéditeur (ex.
   `contact@votredomaine.bj`) et le valider.
5. **SMTP & API → API Keys** : créer une clé API (accès SMTP/API).
   Conserver la clé `xkeysib-...` : elle ne sera plus affichée en entier.

## 2. Configurer le SMTP personnalisé dans Supabase

La confirmation d'adresse et la réinitialisation du mot de passe sont envoyées
par Supabase Auth, via le SMTP Brevo.

1. **SMTP & API → SMTP** dans Brevo : relever l'identifiant SMTP et créer une
   **clé SMTP** (différente de la clé API). L'hôte est `smtp-relay.brevo.com`.
2. Ouvrir **Supabase Dashboard → Authentication → Emails → SMTP Settings**.
3. Activer **Custom SMTP** et renseigner :
   - **Host** : `smtp-relay.brevo.com`
   - **Port** : `587` (STARTTLS) — `465` fonctionne aussi en TLS implicite
   - **Username** : l'identifiant SMTP Brevo (souvent l'e-mail du compte)
   - **Password** : la clé SMTP Brevo
   - **Sender email** : l'adresse vérifiée, par exemple `contact@votredomaine.bj`
   - **Sender name** : `SchoolHub`
4. Enregistrer.

## 3. Activer la confirmation d'e-mail

1. **Authentication → Providers → Email** : vérifier que **Confirm email** est
   activé.
2. **Authentication → URL Configuration** :
   - **Site URL** : `https://votre-domaine` (ou `http://localhost:3000` en local) ;
   - **Redirect URLs** : ajouter `https://votre-domaine/auth/confirmation` et
     `http://localhost:3000/auth/confirmation`.
3. **Authentication → Email Templates → Confirm signup** : adapter le texte en
   français. Le lien doit rester `{{ .ConfirmationURL }}`.

Sans cette étape, l'utilisateur créé par l'inscription libre ne peut pas se
connecter : Supabase refuse une adresse non confirmée.

## 4. Variables d'environnement

À renseigner dans `.env.local` (jamais dans Git) et dans les variables du
projet Vercel :

| Variable | Rôle |
|---|---|
| `BREVO_API_KEY` | clé API Brevo pour les e-mails applicatifs |
| `EMAIL_FROM` | expéditeur vérifié, ex. `SchoolHub <contact@votredomaine.bj>` |
| `APP_URL` | URL publique utilisée dans les liens des e-mails |
| `DUREE_ESSAI_JOURS` | durée de l'essai (30) |
| `DONNEES_CONSERVEES_JOURS_APRES_ESSAI` | conservation après l'essai (60) |
| `PURGE_AUTOMATIQUE` | `false` par défaut ; `true` pour autoriser la purge réelle |

Si `BREVO_API_KEY` ou `EMAIL_FROM` est vide, l'application utilise
l'adaptateur `mock` : les e-mails sont seulement écrits dans la console, sans
destinataire ni contenu.

## 5. E-mails applicatifs

Les e-mails envoyés par l'application elle-même (bienvenue, rappels d'essai,
avertissements de suppression) passent par `EmailProvider` :

- adaptateur `mock` par défaut (développement et test) ;
- adaptateur HTTP Brevo si la clé et l'expéditeur sont configurés
  (`POST https://api.brevo.com/v3/smtp/email`, en-tête `api-key`).

Ils ne contiennent aucune donnée d'élève. Chaque envoi est journalisé dans
`email_log` (type, école, date, identifiant Brevo) avec une contrainte
d'unicité `(school_id, type)` : un même e-mail n'est jamais envoyé deux fois.

## 6. Vérifier

1. Créer un compte de test via `/inscription`.
2. Vérifier la réception de l'e-mail de confirmation.
3. Cliquer le lien : la page `/auth/confirmation` doit afficher « Adresse
   confirmée ».
4. Se connecter : l'essai a démarré à la date de confirmation.
5. Dans Supabase, contrôler `schools.trial_ends_at` et la ligne `email_log`
   après le premier passage du cron.

### 6.1 Recette réelle des six e-mails applicatifs (22 décembre 2026)

Les six modèles ont été envoyés via l'API Brevo réelle vers le compte de test
(`EMAIL_FROM` = `SchoolHub <mikaelbohime8@gmail.com>`) puis contrôlés dans les
événements Brevo :

| Type | Sujet | Statut Brevo |
|---|---|---|
| `welcome` | Votre essai gratuit a commencé | `delivered` |
| `trial_reminder_7` | Votre essai se termine dans 7 jours | `delivered` |
| `trial_reminder_1` | Votre essai se termine demain | `delivered` |
| `trial_ended` | Votre essai est terminé : le compte passe en lecture seule | `delivered` |
| `deletion_warning_30` | Vos données seront supprimées dans 30 jours | `delivered` |
| `deletion_warning_7` | Suppression définitive de vos données dans 7 jours | `delivered` |

Pour refaire cette vérification, envoyer chaque modèle via `createEmailProvider`
+ `buildEmailTemplate` avec les variables `BREVO_API_KEY` et `EMAIL_FROM`
locales (jamais en clair dans un journal ou un commit), puis suivre les
événements dans Brevo. Ne pas laisser de script temporaire dans le dépôt.

## 7. Dépannage

- **Aucun e-mail reçu** : vérifier le dossier spam, l'authentification du
  domaine Brevo, puis `Authentication → Logs` dans Supabase.
- **« Email not confirmed »** : la confirmation n'a pas été activée ou le lien a
  expiré ; utiliser « Renvoyer l'e-mail » sur la page de vérification.
- **Lien expiré ou déjà utilisé** : la page `/auth/confirmation` affiche un
  message dédié et propose de demander un nouvel e-mail.
- **Erreur SMTP** : le port 587 utilise STARTTLS, le port 465 le TLS implicite ;
  vérifier que la clé SMTP Brevo est active et que l'expéditeur est validé.
- **Erreur 401 côté API Brevo** : vérifier que `BREVO_API_KEY` est une clé API
  (et non une clé SMTP) et qu'elle est active.
