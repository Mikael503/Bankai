# Design — « Je n'ai pas de compte » sur la page de connexion

Date : 2026-11-29  
Statut : design validé par l'utilisateur, en attente de relecture du document écrit.

## 1. Contexte

L'application est un SaaS multi-établissements pour écoles privées du Bénin. Les comptes ne sont pas auto-inscriptibles : l'administrateur plateforme crée une école et le profil directeur (`createSchool`), puis le directeur crée les profils secrétaires (`createStaff`). Chaque profil est rattaché à une `school_id` et à un rôle, et les politiques RLS de `supabase/migrations/0002_rls.sql` isolent les données par école.

Un `auth.signUp()` libre produirait un compte sans profil : `resolveSession()` lui attribuerait le rôle `secretary` avec `schoolId: null`, donc une session connectée mais sans aucune donnée visible. Le README classe d'ailleurs « inscriptions en ligne » et « invitation par e-mail » parmi les limites V1, hors périmètre.

La page de connexion (`src/app/connexion/page.tsx`) affiche aujourd'hui un message d'aide statique selon le mode démo ou Supabase, mais aucun chemin pour une personne sans compte.

## 2. Objectif et décision

Objectif : rendre visible, depuis la connexion, la marche à suivre pour une personne qui n'a pas encore de compte, sans créer de surface d'inscription non sécurisée.

Décision retenue avec l'utilisateur : un lien « Je n'ai pas de compte ? » qui déplie un encart explicatif. Le message indique qui contacter ; aucune adresse e-mail n'est inventée et aucune donnée n'est collectée.

## 3. Design retenu

Fichier unique : `src/app/connexion/page.tsx`, composant client existant.

Comportement :

- un bouton « Je n'ai pas de compte ? » est placé sous le bouton « Se connecter » ;
- un état local `showSignupHelp`, initialisé à `false`, pilote l'affichage ;
- au clic, l'encart affiche : « Demandez au directeur de votre école ou à l'administrateur de la plateforme de créer votre accès. Les comptes sont créés par l'équipe de votre école. » ;
- le libellé du bouton devient « Masquer » quand l'encart est ouvert ;
- l'encart est affiché indifféremment en mode démo et en mode Supabase.

Accessibilité :

- bouton `type="button"` pour ne pas soumettre le formulaire ;
- `aria-expanded` et `aria-controls` reliant le bouton à l'encart ;
- `id` stable sur l'encart ;
- focus visible conservé, Libellés et textes en français.

Périmètre technique : aucune Server Action, aucune migration SQL, aucune variable d'environnement, aucun e-mail en dur, aucun journal, aucune écriture ni stockage. L'œil d'affichage du mot de passe et le message d'erreur existants restent inchangés.

## 4. Alternatives écartées

- **Texte toujours visible** : plus simple, mais noie le formulaire et ne se lit pas comme un lien « pas de compte ».
- **Page `/inscription` dédiée** : surdimensionnée pour un message statique et laisserait croire à une auto-inscription possible.
- **Inscription avec code d'invitation** : nécessiterait une migration, un code à usage unique et expirant, et des tests de sécurité. Reporté.
- **Création d'école en libre-service depuis le simulateur** : recoupe la facturation annuelle V2.1 et le démarrage de l'essai. Reporté.

## 5. Vérification

Aucun test unitaire nouveau : la modification est purement présentationnelle dans un composant client, sans logique métier ni nouvelle dépendance. La couverture existante reste de 159 tests.

Avant livraison : `npm run lint && npm run typecheck && npm test && npm run build` doivent rester verts, et un commit doit être créé sur la branche `v2-1`, sans push ni migration appliquée.
