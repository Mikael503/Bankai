# « Je n'ai pas de compte » Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter sur la page de connexion un lien qui explique aux personnes sans compte qu'elles doivent demander la création de leur accès au directeur de leur école ou à l'administrateur de la plateforme.

**Architecture:** Modification unique d'un composant client existant, `src/app/connexion/page.tsx`. Un état local bascule un encart d'aide rendu en permanence masqué via l'attribut `hidden`, afin que `aria-controls` pointe toujours vers un élément existant. Aucune Server Action, aucun repository, aucune migration, aucune variable d'environnement, aucun e-mail en dur et aucun journal ne sont ajoutés.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 3, Vitest 2, ESLint.

## Global Constraints

- Interface 100 % française ; apostrophes échappées en JSX (`&apos;`) comme dans le code existant.
- Aucun secret, numéro de téléphone, corps de message ni e-mail en dur ; aucun appel à `logger.ts` nécessaire car rien n'est journalisé.
- Aucun `auth.signUp()`, aucune écriture Supabase, aucune migration SQL, aucune nouvelle dépendance.
- Aucun test unitaire nouveau : la stack ne contient ni `jsdom` ni `@testing-library/react` (voir `package.json`), et le spec validé exclut toute nouvelle dépendance. La preuve se fait par `typecheck`, `lint`, les 159 tests existants et `build`.
- Commit sur la branche locale `v2-1` ; aucun push, aucune migration appliquée, aucun paiement ni envoi réel.
- Avant livraison : `npm run lint && npm run typecheck && npm test && npm run build` doivent tous retourner 0.

---

### Task 1: Encart d'aide « Je n'ai pas de compte ? »

**Files:**
- Modify: `src/app/connexion/page.tsx` (état local, bouton et encart)

**Interfaces:**
- Consumes: `useState` depuis `react`, déjà importé en ligne 3 du fichier ; classes utilitaires `btn-primary`, `text-brand-700`, `focus:ring-brand-100` déjà utilisées dans le projet.
- Produces: aucun symbole exporté ; comportement UI uniquement. L'identifiant DOM `signup-help` est la seule nouvelle référence, utilisée par `aria-controls` et `id`.

- [ ] **Step 1: Confirmer l'état initial du fichier**

Run: `git show HEAD:src/app/connexion/page.tsx | Select-String -Pattern "showPassword|Se connecter|Mode démo"`

Expected: le fichier contient `showPassword`, le bouton `Se connecter` et le paragraphe `Mode démo`, mais aucune occurrence de `showSignupHelp` ni de `Je n'ai pas de compte`.

- [ ] **Step 2: Ajouter l'état local**

Dans `src/app/connexion/page.tsx`, remplacer :

```tsx
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
```

par :

```tsx
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignupHelp, setShowSignupHelp] = useState(false);
```

- [ ] **Step 3: Ajouter le bouton et l'encart dans le formulaire**

Remplacer :

```tsx
          <button className="btn-primary w-full" disabled={pending} type="submit">
            {pending ? "Connexion…" : "Se connecter"}
          </button>
        </form>
```

par :

```tsx
          <button className="btn-primary w-full" disabled={pending} type="submit">
            {pending ? "Connexion…" : "Se connecter"}
          </button>
          <button
            type="button"
            className="text-sm text-brand-700 underline underline-offset-2 hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
            aria-expanded={showSignupHelp}
            aria-controls="signup-help"
            onClick={() => setShowSignupHelp((value) => !value)}
          >
            {showSignupHelp ? "Masquer" : "Je n&apos;ai pas de compte ?"}
          </button>
          <p
            id="signup-help"
            hidden={!showSignupHelp}
            className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"
          >
            Demandez au directeur de votre école ou à l&apos;administrateur de la plateforme de créer votre accès. Les comptes sont créés par l&apos;équipe de votre école.
          </p>
        </form>
```

Notes d'implémentation :
- `type="button"` empêche la soumission du formulaire ;
- l'encart est toujours rendu et masqué par `hidden={...}`, donc `aria-controls` résout toujours vers un élément existant (Tailwind preflight applique `[hidden] { display: none }`) ;
- le même encart s'affiche en mode démo et en mode Supabase, conformément au spec.

- [ ] **Step 4: Vérifier le typage**

Run: `npm run typecheck`

Expected: exit code 0, aucune erreur TypeScript.

- [ ] **Step 5: Vérifier le lint**

Run: `npm run lint`

Expected: exit code 0, notamment aucune erreur `react/no-unescaped-entities`.

- [ ] **Step 6: Vérifier les tests existants**

Run: `npm test`

Expected: `Test Files 32 passed (32)`, `Tests 159 passed (159)`, exit code 0.

- [ ] **Step 7: Vérifier le build**

Run: `npm run build`

Expected: exit code 0, compilation de `/connexion` réussie.

- [ ] **Step 8: Commit**

```bash
git add src/app/connexion/page.tsx
git commit -m "feat(connexion): explain how to get an account"
```

Expected: un seul fichier modifié, commit créé sur `v2-1`.

## Self-review

- **Couverture du spec** : bouton « Je n'ai pas de compte ? » (étape 3), texte exact (étape 3), libellé « Masquer » (étape 3), `type="button"` / `aria-expanded` / `aria-controls` / `id` (étape 3), affichage dans les deux modes (note de l'étape 3), absence de serveur/migration/env/e-mail/log (Global Constraints), vérification complète (étapes 4 à 7). Aucun écart.
- **Placeholders** : aucun `TBD`, `TODO`, « implement later » ni étape sans code explicite.
- **Cohérence des types** : aucun nouveau type ni signature ; `showSignupHelp` est le seul nouvel identifiant et est utilisé de façon identique à l'état 2 et à l'étape 3.
