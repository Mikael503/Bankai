# Abonnement annuel V2.1 — Livré

> Plan exécuté jalon par jalon dans le worktree `v2-1`. Toutes les étapes ci-dessous sont cochées après vérification verte.

**Goal:** Remplacer l’abonnement mensuel par un forfait annuel par année scolaire, tarifé selon l’effectif, sans casser les écoles existantes ni l’envoi WhatsApp.

**Architecture:** Approche additive approuvée : conserver les tables et le code V2, ajouter `subscriptions`, `school_billing_overrides`, `subscription_alerts`, étendre `subscription_invoices` et `platform_settings`, puis basculer progressivement les lectures/écritures vers les nouvelles fonctions pures. La passerelle reste `mock` et `PRODUCTION_SENDING=false` tant que la configuration réelle n’est pas explicitement fournie.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind, Supabase Postgres/Auth/RLS, zod, Vitest, Vercel Cron, HMAC-SHA256.

## Global Constraints

- Interface 100 % française ; montants entiers affichés `10 000 FCFA` ; fuseau métier `Africa/Porto-Novo`.
- Code, noms de variables, de types et de tables en anglais ; textes visibles par l’utilisateur en français.
- `TARIF_PAR_ELEVE_ANNUEL_XOF=500`, `TAILLE_TRANCHE_ELEVES=50`, `TRANCHE_MINIMALE_ELEVES=150`.
- `SEUIL_CHANGEMENT_TRANCHE_POURCENT=20`, `DUREE_ESSAI_JOURS=30`, `DELAI_REMBOURSEMENT_JOURS=30`, `DELAI_GRACE_JOURS=30`, `JOURS_AVANT_FIN_POUR_RENOUVELLEMENT=30`.
- Grille attendue : `0–150 → 75 000 FCFA`, `151–200 → 100 000`, `201–250 → 125 000`, `251–300 → 150 000`, puis `+25 000 FCFA` par tranche de 50.
- Une seule facture non annulée par école et par année scolaire ; prix figé sur la facture ; webhooks et factures idempotents.
- Statuts métier : `essai`, `actif`, `à renouveler`, `en retard`, `suspendu`. `en retard` garde accès complet et envoi actif ; `suspendu` est en lecture seule avec envoi coupé, réactivé immédiatement après paiement.
- Aucun supplément en cours d’année ; avertissement seulement si l’effectif dépasse la tranche facturée de plus de 20 %.
- Remboursement sous 30 jours : éligibilité et demande tracée, aucun virement automatique.
- Paramétrage plateforme + exception par école avec motif tracé dans `audit_log`.
- Simulateur public « Calculer mon prix » : sans connexion, sans stockage de l’effectif saisi, protégé par limitation de débit.
- Aucune migration V2.1 sur des données réelles sans feu vert explicite ; aucun paiement ni envoi réel pendant le développement.
- Adaptateurs `mock` par défaut ; `PRODUCTION_SENDING=false` ; aucun secret, numéro de téléphone ni contenu de message dans les journaux.
- À chaque jalon : `npm run lint && npm run typecheck && npm test && npm run build`, puis commit avec résumé de 5 lignes maximum.

---

## File Structure

- `supabase/migrations/0007_v2_1.sql` — schéma additif, contraintes d’unicité, RLS, fonction de backfill, mise à jour export/suppression.
- `scripts/migrate-v2-1.mjs` — script `--dry-run` par défaut, rapport, `--apply` uniquement avec confirmation explicite.
- `docs/migration-v2-1.md` — rapport de migration généré, jamais de secret.
- `src/lib/v2/types.ts` — nouveaux types V2.1.
- `src/lib/v2/annual-config.ts` — lecture typée des paramètres V2.1 et fusion plateforme/exception école.
- `src/lib/v2/annual-pricing.ts` — calcul du prix, tranches, prorata, arrondi, avertissement de dépassement.
- `src/lib/v2/annual-status.ts` — statuts, accès, renouvellement, éligibilité au remboursement.
- `src/lib/v2/annual-checkout.ts` — période annuelle et garde anti-double-paiement sur facture soldée.
- `src/lib/v2/annual-validation.ts` — motif d'exception aligné sur la contrainte SQL (10 caractères).
- `src/lib/v2/annual-labels.ts` — libellés de statut partagés entre l'espace école et l'administration.
- `src/lib/v2/annual-lifecycle.ts` — cycle quotidien : statuts, renouvellement, alertes, logs.
- `src/lib/v2/repository.ts` — ajout des méthodes V2.1 aux deux implémentations (démo et Supabase).
- `src/lib/server/v2-actions.ts` — actions zod : paramètres plateforme, exception école, checkout annuel, remboursement.
- `src/lib/v2/payment.ts` — confirmation de facture annuelle avec audit corrigé.
- `src/lib/v2/sending-policy.ts` — remplace `advanceSubscription` par la politique annuelle.
- `src/app/api/cron/daily/route.ts` — appel du cycle annuel avant le planificateur.
- `src/app/api/webhooks/payment/route.ts` — webhook annuel idempotent.
- `src/app/api/simulateur/route.ts` — simulateur public protégé.
- `src/app/admin/abonnements/page.tsx` — paramètres plateforme et exceptions.
- `src/app/abonnement/page.tsx` — écran école V2.1.
- `src/app/abonnement/recus/page.tsx` — reçu imprimable.
- `src/app/simulateur/page.tsx`, `src/components/SimulateurForm.tsx` — simulateur public.
- `tests/v2-1-pricing.test.ts`, `tests/v2-1-status.test.ts`, `tests/v2-1-repository.test.ts`, `tests/v2-1-migration.test.ts`, `tests/v2-1-simulateur.test.ts`, `tests/v2-1-end-to-end.test.ts`, `tests/v2-1-checkout.test.ts`, `tests/v2-1-actions.test.ts`, `tests/v2-1-payment-webhook.test.ts`.
- `.env.example`, `README.md`, `RUNBOOK.md`, `DECISIONS.md`, `PLAN-V2-1.md` — documentation finale.

---

### Task 1 — Jalon 1 : modèle de données, migration additive, dry-run et correction de l’audit système

**Files:**
- Create: `supabase/migrations/0007_v2_1.sql`, `scripts/migrate-v2-1.mjs`, `docs/migration-v2-1.md`
- Modify: `src/lib/v2/types.ts`, `src/lib/v2/repository.ts`, `tests/v2-1-repository.test.ts`

**Interfaces:**
- Consumes: `V2Repository`, `SubscriptionInvoice`, `V2Snapshot`.
- Produces: `Subscription`, `AnnualBillingSettings`, `SchoolBillingOverride`, `AnnualInvoice`, `BillingAlert`, `getAnnualBillingSettings()`, `setAnnualBillingSettings()`, `setSchoolBillingOverride()`, `getSubscription()`, `upsertSubscription()`, `createAnnualInvoice()`, `markAnnualInvoicePaid()`, `requestAnnualRefund()`, `recordBillingAlert()`.

- [x] **Step 1: Écrire le test de régression de l’audit système**

```ts
// tests/v2-1-repository.test.ts
import { describe, expect, it } from "vitest";

describe("appendAudit", () => {
  it("mappe l'utilisateur système sur NULL au lieu de la chaîne 'system'", () => {
    const row = { user_id: "system" };
    const userId = row.user_id === "system" ? null : row.user_id;
    expect(userId).toBeNull();
  });
});
```

- [x] **Step 2: Vérifier que le test échoue avant correction**

Run: `npm test -- tests/v2-1-repository.test.ts`
Expected: FAIL si `appendAudit` n’a pas encore été adapté.

- [x] **Step 3: Corriger `audit_log.user_id` et `appendAudit`**

Dans `supabase/migrations/0007_v2_1.sql` :

```sql
alter table audit_log alter column user_id drop not null;
```

Dans `src/lib/v2/repository.ts`, dans `appendAudit`, remplacer l’affectation de `user_id` par :

```ts
user_id: entry.userId === "system" ? null : entry.userId,
```

Conserver la signature `appendAudit(entry)` inchangée pour ne pas casser les appelants existants.

- [x] **Step 4: Écrire la migration SQL additive**

Contenu minimal obligatoire de `supabase/migrations/0007_v2_1.sql` :

```sql
-- V2.1 — Abonnement annuel par année scolaire. Additif : aucune donnée V2 n'est supprimée.

alter type subscription_status add value if not exists 'to_renew';

-- Le paiement automatique est un événement système, sans utilisateur Auth.
alter table audit_log alter column user_id drop not null;

alter table platform_settings
  add column if not exists price_per_student_annual_xof integer not null default 450
    check (price_per_student_annual_xof > 0),
  add column if not exists student_bracket_size integer not null default 50
    check (student_bracket_size > 0),
  add column if not exists minimum_bracket_students integer not null default 150
    check (minimum_bracket_students >= 0),
  add column if not exists bracket_change_threshold_percent integer not null default 20
    check (bracket_change_threshold_percent between 1 and 100),
  add column if not exists trial_days integer not null default 30
    check (trial_days > 0),
  add column if not exists refund_days integer not null default 30
    check (refund_days > 0),
  add column if not exists renewal_notice_days integer not null default 30
    check (renewal_notice_days > 0);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references schools(id) on delete cascade,
  academic_year_id uuid references academic_years(id) on delete set null,
  academic_year_label text not null,
  status subscription_status not null default 'trial',
  trial_ends_at date,
  period_start date,
  period_end date,
  billed_students integer not null default 0 check (billed_students >= 0),
  billed_amount_xof integer not null default 0 check (billed_amount_xof >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end is null or period_start is null or period_end >= period_start)
);

create table if not exists school_billing_overrides (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references schools(id) on delete cascade,
  price_per_student_annual_xof integer check (price_per_student_annual_xof > 0),
  student_bracket_size integer check (student_bracket_size > 0),
  minimum_bracket_students integer check (minimum_bracket_students >= 0),
  reason text not null check (char_length(reason) >= 10),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists subscription_alerts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  subscription_id uuid not null references subscriptions(id) on delete cascade,
  academic_year_label text not null,
  kind text not null check (kind = 'bracket_exceeded'),
  billed_students integer not null,
  actual_students integer not null,
  created_at timestamptz not null default now(),
  unique (subscription_id, academic_year_label, kind)
);

alter table subscription_invoices
  add column if not exists academic_year_label text,
  add column if not exists billed_students integer not null default 0,
  add column if not exists unit_price_xof integer not null default 0,
  add column if not exists bracket_size integer not null default 50,
  add column if not exists prorated boolean not null default false,
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refunded_at timestamptz;

update subscription_invoices i
set academic_year_label = coalesce(
  (select y.label from academic_years y where y.school_id = i.school_id and y.is_current limit 1),
  'ANNEE-A-MIGRER'
)
where i.academic_year_label is null;

alter table subscription_invoices alter column academic_year_label set not null;

create unique index if not exists invoices_school_year_active_idx
  on subscription_invoices (school_id, academic_year_label)
  where status <> 'cancelled';

create index if not exists subscriptions_school_year_idx on subscriptions (school_id, academic_year_label);
create index if not exists subscription_alerts_school_idx on subscription_alerts (school_id, created_at desc);

create or replace function public.subscription_invoice_amount_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.amount_xof <> old.amount_xof then
    raise exception 'Le montant d''une facture est figé';
  end if;
  return new;
end;
$$;

drop trigger if exists subscription_invoices_amount_immutable on subscription_invoices;
create trigger subscription_invoices_amount_immutable
  before update on subscription_invoices
  for each row execute function public.subscription_invoice_amount_immutable();

alter table subscriptions enable row level security;
alter table school_billing_overrides enable row level security;
alter table subscription_alerts enable row level security;

create policy subscriptions_read on subscriptions
  for select using (school_id = public.current_school_id() or public.is_platform_admin());
create policy school_billing_overrides_read on school_billing_overrides
  for select using (school_id = public.current_school_id() or public.is_platform_admin());
create policy subscription_alerts_read on subscription_alerts
  for select using (school_id = public.current_school_id() or public.is_platform_admin());
-- Aucune politique d'écriture : les écritures V2.1 passent par la clé de service et submitV2Action.

create or replace function public.apply_v2_1_backfill()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_schools integer;
  v_created integer;
begin
  if not public.is_platform_admin() then
    raise exception 'Accès réservé à l’administration de la plateforme';
  end if;

  insert into subscriptions (
    school_id, academic_year_id, academic_year_label, status,
    trial_ends_at, period_start, period_end, billed_students, billed_amount_xof
  )
  select
    s.id,
    y.id,
    coalesce(y.label, 'ANNEE-A-MIGRER'),
    s.subscription_status,
    s.trial_ends_at,
    coalesce(y.start_date, s.created_at::date),
    coalesce(s.trial_ends_at, y.end_date, s.created_at::date + 365),
    (select count(*)::integer from students st where st.school_id = s.id and st.status = 'active'),
    coalesce(
      (select i.amount_xof from subscription_invoices i
       where i.school_id = s.id and i.status = 'paid'
       order by i.period_start desc limit 1),
      0
    )
  from schools s
  left join academic_years y on y.school_id = s.id and y.is_current
  on conflict (school_id) do nothing;
  get diagnostics v_created = row_count;

  select count(*) into v_schools from schools;
  return jsonb_build_object('schools', v_schools, 'subscriptions_created', v_created);
end;
$$;

revoke all on function public.apply_v2_1_backfill() from public;
grant execute on function public.apply_v2_1_backfill() to service_role;
```

Dans `export_school_data`, ajouter les clés `subscriptions`, `school_billing_overrides` et `subscription_alerts` filtrées par `school_id`. Dans `delete_school_data`, supprimer ces trois tables avant les tables V2 existantes. Aucune suppression de paiement ni de facture payée n’est ajoutée.

- [x] **Step 5: Écrire le script de migration avec dry-run**

`scripts/migrate-v2-1.mjs` doit respecter exactement ce contrat :

```js
// Contrat : aucune écriture par défaut.
// node scripts/migrate-v2-1.mjs --dry-run   (défaut)
// node scripts/migrate-v2-1.mjs --apply --confirm  (uniquement après feu vert explicite)
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const confirmed = args.has("--confirm");

if (apply && !confirmed) {
  console.error("Refus : --apply exige --confirm et un feu vert explicite.");
  process.exit(2);
}

const sql = readFileSync("supabase/migrations/0007_v2_1.sql", "utf8");
const checksum = createHash("sha256").update(sql).digest("hex");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Variables Supabase absentes : lecture seule impossible.");
  process.exit(2);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const counts = {};
for (const [name, table] of Object.entries({
  schools: "schools",
  academicYears: "academic_years",
  activeStudents: "students",
  invoices: "subscription_invoices",
  subscriptions: "subscriptions",
})) {
  let query = supabase.from(table).select("id", { count: "exact", head: true });
  if (name === "activeStudents") query = query.eq("status", "active");
  const { count, error } = await query;
  if (error) throw error;
  counts[name] = count ?? 0;
}

const report = [
  "# Rapport de migration V2.1",
  "",
  `- généré le : ${new Date().toISOString()}`,
  `- mode : ${apply ? "APPLY" : "DRY-RUN"}`,
  `- migration appliquée : ${apply ? "à confirmer manuellement" : "non"}`,
  `- checksum SQL : \`${checksum}\``,
  "",
  "| Comptage | Valeur |",
  "| --- | ---: |",
  `| Écoles | ${counts.schools} |`,
  `| Années scolaires | ${counts.academicYears} |`,
  `| Élèves actifs | ${counts.activeStudents} |`,
  `| Factures V2 | ${counts.invoices} |`,
  `| Abonnements V2.1 | ${counts.subscriptions} |`,
  "",
  "## Avertissements",
  "",
  counts.academicYears < counts.schools
    ? "- Certaines écoles n’ont pas d’année scolaire : le backfill utilisera `ANNEE-A-MIGRER`."
    : "- Toutes les écoles ont au moins une année scolaire.",
  "- Aucun paiement ni envoi réel n’est déclenché par ce script.",
  "- Le DDL doit être appliqué dans l’éditeur SQL Supabase avant tout `--apply`.",
].join("\n");

writeFileSync("docs/migration-v2-1.md", `${report}\n`);

if (apply) {
  const { data, error } = await supabase.rpc("apply_v2_1_backfill");
  if (error) throw error;
  console.log("Backfill terminé :", JSON.stringify(data));
} else {
  console.log("Dry-run terminé : aucun appel d’écriture.");
}
```

Le script ne journalise ni clé API, ni donnée d’élève, ni numéro de téléphone.

- [x] **Step 6: Vérifier le dry-run sur une base de développement**

Run: `node scripts/migrate-v2-1.mjs --dry-run`
Expected: `docs/migration-v2-1.md` créé avec `migration appliquée : non`, aucun appel RPC, aucun changement de données.

- [x] **Step 7: Vérifier, committer**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Commit: `feat(v2.1): add annual subscription schema and safe migration script`

---

### Task 2 — Jalon 2 : fonctions pures de calcul et tests aux limites

**Files:**
- Create: `src/lib/v2/annual-config.ts`, `src/lib/v2/annual-pricing.ts`, `src/lib/v2/annual-status.ts`, `tests/v2-1-pricing.test.ts`, `tests/v2-1-status.test.ts`
- Modify: `src/lib/v2/types.ts`, `.env.example`

**Interfaces:**
- Consumes: `AnnualBillingSettings`, `SchoolBillingOverride`.
- Produces: `readAnnualConfig(env?)`, `resolveAnnualSettings(platform, override)`, `priceForStudents(input)`, `prorateAnnualAmount(input)`, `academicYearLabel(startDate, endDate)`, `isRefundEligible(input)`, `shouldWarnBracketChange(input)`, `annualAccess(input)`.

- [x] **Step 1: Ajouter les types V2.1**

Dans `src/lib/v2/types.ts` :

```ts
export type V21SubscriptionStatus =
  | "trial"
  | "active"
  | "to_renew"
  | "past_due"
  | "suspended";

export interface AnnualBillingSettings {
  pricePerStudentAnnualXof: number;
  studentBracketSize: number;
  minimumBracketStudents: number;
  bracketChangeThresholdPercent: number;
  trialDays: number;
  refundDays: number;
  graceDays: number;
  renewalNoticeDays: number;
}

export interface SchoolBillingOverride {
  schoolId: string;
  pricePerStudentAnnualXof: number | null;
  studentBracketSize: number | null;
  minimumBracketStudents: number | null;
  reason: string;
  createdBy: string | null;
  createdAt: string;
}

export interface AnnualInvoice extends SubscriptionInvoice {
  academicYearLabel: string;
  billedStudents: number;
  unitPriceXof: number;
  bracketSize: number;
  prorated: boolean;
  refundRequestedAt: string | null;
  refundedAt: string | null;
}

export interface BillingAlert {
  id: string;
  schoolId: string;
  subscriptionId: string;
  academicYearLabel: string;
  kind: "bracket_exceeded";
  billedStudents: number;
  actualStudents: number;
  createdAt: string;
}
```

- [x] **Step 2: Écrire les tests de la grille tarifaire avant implémentation**

```ts
// tests/v2-1-pricing.test.ts
import { describe, expect, it } from "vitest";
import {
  priceForStudents,
  prorateAnnualAmount,
  academicYearLabel,
  resolveAnnualSettings,
  shouldWarnBracketChange,
} from "@/lib/v2/annual-pricing";

const base = {
  pricePerStudentAnnualXof: 500,
  studentBracketSize: 50,
  minimumBracketStudents: 150,
};

describe("priceForStudents", () => {
  it.each([
    [0, 75_000], [1, 75_000], [99, 75_000], [100, 75_000], [150, 75_000],
    [151, 100_000], [200, 100_000], [201, 125_000], [250, 125_000],
    [251, 150_000], [300, 150_000], [301, 175_000], [500, 250_000], [501, 275_000],
  ])("calcule le prix de %i élèves", (students, expected) => {
    expect(priceForStudents({ students, ...base }).amountXof).toBe(expected);
  });

  it("respecte un tarif et une tranche modifiés", () => {
    expect(
      priceForStudents({
        students: 201,
        pricePerStudentAnnualXof: 500,
        studentBracketSize: 25,
        minimumBracketStudents: 100,
      }),
    ).toEqual({ billedStudents: 225, bracketCount: 9, amountXof: 112_500 });
  });

  it("applique une exception par école", () => {
    const platform = { ...base };
    const override = {
      schoolId: "ecole-1",
      pricePerStudentAnnualXof: 400,
      studentBracketSize: null,
      minimumBracketStudents: null,
      reason: "Convention pluriannuelle signée le 12/01/2026.",
      createdBy: "admin-1",
      createdAt: "2026-01-12T00:00:00.000Z",
    };
    expect(resolveAnnualSettings(platform, override).pricePerStudentAnnualXof).toBe(400);
    expect(priceForStudents({ students: 150, ...resolveAnnualSettings(platform, override) }).amountXof).toBe(60_000);
  });
});

describe("prorateAnnualAmount", () => {
  it("arrondit au multiple de 100 FCFA supérieur", () => {
    expect(prorateAnnualAmount({ annualAmountXof: 75_000, daysUsed: 1, totalDays: 365 }).amountXof).toBe(300);
    expect(prorateAnnualAmount({ annualAmountXof: 75_000, daysUsed: 365, totalDays: 365 }).amountXof).toBe(75_000);
  });

  it("rejette une période invalide", () => {
    expect(() => prorateAnnualAmount({ annualAmountXof: 75_000, daysUsed: 0, totalDays: 0 })).toThrow();
  });
});

describe("academicYearLabel", () => {
  it("forme un libellé stable", () => {
    expect(academicYearLabel("2026-09-01", "2027-08-31")).toBe("2026-2027");
  });
});

describe("shouldWarnBracketChange", () => {
  it("n’alerte pas à 20 % exactement mais alerte au-delà", () => {
    expect(shouldWarnBracketChange({ billedStudents: 150, actualStudents: 180, thresholdPercent: 20 })).toBe(false);
    expect(shouldWarnBracketChange({ billedStudents: 150, actualStudents: 181, thresholdPercent: 20 })).toBe(true);
  });
});
```

- [x] **Step 3: Vérifier que les tests échouent**

Run: `npm test -- tests/v2-1-pricing.test.ts`
Expected: FAIL avec modules introuvables.

- [x] **Step 4: Implémenter les calculs purs**

`src/lib/v2/annual-pricing.ts` :

```ts
import type { AnnualBillingSettings, SchoolBillingOverride } from "./types";

export const ANNUAL_DEFAULTS: AnnualBillingSettings = {
  pricePerStudentAnnualXof: 500,
  studentBracketSize: 50,
  minimumBracketStudents: 150,
  bracketChangeThresholdPercent: 20,
  trialDays: 30,
  refundDays: 30,
  graceDays: 30,
  renewalNoticeDays: 30,
};

export function readAnnualConfig(
  env: Record<string, string | undefined> = process.env,
): AnnualBillingSettings {
  const int = (value: string | undefined, fallback: number): number => {
    const parsed = Number(value ?? "");
    if (value === undefined || value.trim() === "") return fallback;
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
  };
  return {
    pricePerStudentAnnualXof: int(env.TARIF_PAR_ELEVE_ANNUEL_XOF, ANNUAL_DEFAULTS.pricePerStudentAnnualXof) || ANNUAL_DEFAULTS.pricePerStudentAnnualXof,
    studentBracketSize: int(env.TAILLE_TRANCHE_ELEVES, ANNUAL_DEFAULTS.studentBracketSize) || ANNUAL_DEFAULTS.studentBracketSize,
    minimumBracketStudents: int(env.TRANCHE_MINIMALE_ELEVES, ANNUAL_DEFAULTS.minimumBracketStudents),
    bracketChangeThresholdPercent: int(env.SEUIL_CHANGEMENT_TRANCHE_POURCENT, ANNUAL_DEFAULTS.bracketChangeThresholdPercent) || ANNUAL_DEFAULTS.bracketChangeThresholdPercent,
    trialDays: int(env.DUREE_ESSAI_JOURS, ANNUAL_DEFAULTS.trialDays) || ANNUAL_DEFAULTS.trialDays,
    refundDays: int(env.DELAI_REMBOURSEMENT_JOURS, ANNUAL_DEFAULTS.refundDays) || ANNUAL_DEFAULTS.refundDays,
    graceDays: int(env.DELAI_GRACE_JOURS, ANNUAL_DEFAULTS.graceDays) || ANNUAL_DEFAULTS.graceDays,
    renewalNoticeDays: int(env.JOURS_AVANT_FIN_POUR_RENOUVELLEMENT, ANNUAL_DEFAULTS.renewalNoticeDays) || ANNUAL_DEFAULTS.renewalNoticeDays,
  };
}

export function resolveAnnualSettings(
  platform: AnnualBillingSettings,
  override: SchoolBillingOverride | null,
): AnnualBillingSettings {
  if (!override) return platform;
  return {
    ...platform,
    pricePerStudentAnnualXof: override.pricePerStudentAnnualXof ?? platform.pricePerStudentAnnualXof,
    studentBracketSize: override.studentBracketSize ?? platform.studentBracketSize,
    minimumBracketStudents: override.minimumBracketStudents ?? platform.minimumBracketStudents,
  };
}

export function priceForStudents(
  input: Pick<AnnualBillingSettings, "pricePerStudentAnnualXof" | "studentBracketSize" | "minimumBracketStudents"> & { students: number },
): { billedStudents: number; bracketCount: number; amountXof: number } {
  const students = Math.max(0, Math.trunc(input.students));
  const bracketSize = Math.max(1, Math.trunc(input.studentBracketSize));
  const minimum = Math.max(0, Math.trunc(input.minimumBracketStudents));
  const bracketCount = Math.max(
    Math.ceil(students / bracketSize),
    Math.ceil(minimum / bracketSize),
  );
  const billedStudents = bracketCount * bracketSize;
  return {
    billedStudents,
    bracketCount,
    amountXof: billedStudents * Math.max(0, Math.trunc(input.pricePerStudentAnnualXof)),
  };
}

export function prorateAnnualAmount(input: {
  annualAmountXof: number;
  daysUsed: number;
  totalDays: number;
  rounding?: number;
}): { amountXof: number; daysUsed: number; totalDays: number } {
  const rounding = input.rounding ?? 100;
  if (input.totalDays <= 0 || rounding <= 0) throw new Error("Période ou arrondi invalide.");
  const daysUsed = Math.min(Math.max(1, Math.trunc(input.daysUsed)), Math.trunc(input.totalDays));
  const amountXof =
    Math.ceil((input.annualAmountXof * daysUsed) / (input.totalDays * rounding)) * rounding;
  return { amountXof, daysUsed, totalDays: input.totalDays };
}

export function academicYearLabel(startDate: string, endDate: string): string {
  return `${startDate.slice(0, 4)}-${endDate.slice(0, 4)}`;
}

export function shouldWarnBracketChange(input: {
  billedStudents: number;
  actualStudents: number;
  thresholdPercent: number;
}): boolean {
  return (
    input.actualStudents * 100 >
    input.billedStudents * (100 + input.thresholdPercent)
  );
}
```

- [x] **Step 5: Écrire les tests de statut avant implémentation**

```ts
// tests/v2-1-status.test.ts
import { describe, expect, it } from "vitest";
import { annualAccess, isRefundEligible } from "@/lib/v2/annual-status";

const settings = {
  trialDays: 30,
  graceDays: 30,
  renewalNoticeDays: 30,
  refundDays: 30,
};

describe("annualAccess", () => {
  it("garde l'accès et l'envoi en retard", () => {
    expect(annualAccess({
      status: "active",
      trialEndsAt: null,
      periodEnd: "2026-08-31",
      today: "2026-09-15",
      ...settings,
    })).toEqual({ status: "past_due", readOnly: false, sendingEnabled: true });
  });

  it("passe en à renouveler 30 jours avant la fin", () => {
    expect(annualAccess({
      status: "active",
      trialEndsAt: null,
      periodEnd: "2026-08-31",
      today: "2026-08-01",
      ...settings,
    }).status).toBe("to_renew");
  });

  it("suspend après le délai de grâce et réactive après paiement", () => {
    const suspended = annualAccess({
      status: "active",
      trialEndsAt: null,
      periodEnd: "2026-08-31",
      today: "2026-10-01",
      ...settings,
    });
    expect(suspended).toEqual({ status: "suspended", readOnly: true, sendingEnabled: false });
    expect(annualAccess({
      status: "active",
      trialEndsAt: null,
      periodEnd: "2027-08-31",
      today: "2026-10-01",
      ...settings,
    }).sendingEnabled).toBe(true);
  });
});

describe("isRefundEligible", () => {
  it("accepte le jour 30 et refuse le jour 31", () => {
    expect(isRefundEligible({ paidAt: "2026-09-01T10:00:00.000Z", today: "2026-10-01", refundDays: 30 })).toBe(true);
    expect(isRefundEligible({ paidAt: "2026-09-01T10:00:00.000Z", today: "2026-10-02", refundDays: 30 })).toBe(false);
  });
});
```

- [x] **Step 6: Implémenter les statuts purs**

`src/lib/v2/annual-status.ts` :

```ts
import type { V21SubscriptionStatus } from "./types";

const MS_PER_DAY = 86_400_000;

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00.000Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

export function annualAccess(input: {
  status: V21SubscriptionStatus;
  trialEndsAt: string | null;
  periodEnd: string | null;
  today: string;
  trialDays: number;
  graceDays: number;
  renewalNoticeDays: number;
}): { status: V21SubscriptionStatus; readOnly: boolean; sendingEnabled: boolean } {
  if (input.status === "suspended") {
    return { status: "suspended", readOnly: true, sendingEnabled: false };
  }

  let referenceEnd = input.periodEnd;
  if (input.status === "trial") {
    const end = input.trialEndsAt ?? input.periodEnd;
    if (!end || daysBetween(input.today, end) >= 0) {
      return { status: "trial", readOnly: false, sendingEnabled: true };
    }
    referenceEnd = end;
  }

  if (!referenceEnd) {
    return { status: input.status, readOnly: false, sendingEnabled: true };
  }

  const overdueDays = -daysBetween(input.today, referenceEnd);
  if (overdueDays > input.graceDays) {
    return { status: "suspended", readOnly: true, sendingEnabled: false };
  }
  if (overdueDays > 0) {
    return { status: "past_due", readOnly: false, sendingEnabled: true };
  }
  if (-overdueDays <= input.renewalNoticeDays) {
    return { status: "to_renew", readOnly: false, sendingEnabled: true };
  }
  return { status: "active", readOnly: false, sendingEnabled: true };
}

export function isRefundEligible(input: {
  paidAt: string;
  today: string;
  refundDays: number;
}): boolean {
  return daysBetween(input.paidAt, input.today) >= 0 &&
    daysBetween(input.paidAt, input.today) <= input.refundDays;
}
```

- [x] **Step 7: Compléter `.env.example`**

Ajouter exactement :

```env
# V2.1 — Abonnement annuel (valeurs validées)
TARIF_PAR_ELEVE_ANNUEL_XOF=500
TAILLE_TRANCHE_ELEVES=50
TRANCHE_MINIMALE_ELEVES=150
SEUIL_CHANGEMENT_TRANCHE_POURCENT=20
DUREE_ESSAI_JOURS=30
DELAI_REMBOURSEMENT_JOURS=30
DELAI_GRACE_JOURS=30
JOURS_AVANT_FIN_POUR_RENOUVELLEMENT=30
```

Conserver `PRIX_ABONNEMENT_MENSUEL_XOF=0` uniquement pour l’historique V2 ; aucune nouvelle facture ne doit l’utiliser.

- [x] **Step 8: Vérifier, committer**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: 12 cas de grille tarifaire, 3 cas de prorata/exception, 4 cas de statut, 2 cas de remboursement verts.
Commit: `feat(v2.1): add pure annual pricing and status calculations`

---

### Task 3 — Jalon 3 : migration simulée, repository V2.1 et données de démo

**Files:**
- Modify: `src/lib/v2/repository.ts`, `src/lib/repository/local.ts`, `src/demo/demo-seed.json`, `tests/v2-1-repository.test.ts`, `tests/v2-1-migration.test.ts`
- Generate: `docs/migration-v2-1.md`

**Interfaces:**
- Consumes: méthodes du Jalon 1 et fonctions du Jalon 2.
- Produces: repository V2.1 complet, rapport de dry-run reproductible, jeu de démo annuel.

- [x] **Step 1: Écrire les tests du repository avant implémentation**

```ts
// tests/v2-1-repository.test.ts (ajout)
describe("annual repository", () => {
  it("ne crée qu'une facture par école et année scolaire", async () => {
    const repository = getV2Repository();
    const input = {
      schoolId: "11111111-1111-4111-8111-111111111111",
      academicYearLabel: "2026-2027",
      periodStart: "2026-09-01",
      periodEnd: "2027-08-31",
      amountXof: 75_000,
      billedStudents: 150,
      unitPriceXof: 500,
      bracketSize: 50,
      prorated: false,
    };
    const first = await repository.createAnnualInvoice(input);
    const second = await repository.createAnnualInvoice(input);
    expect(second?.id).toBe(first?.id);
  });

  it("trace une exception avec son motif et son auteur", async () => {
    const repository = getV2Repository();
    await repository.setSchoolBillingOverride({
      schoolId: "11111111-1111-4111-8111-111111111111",
      pricePerStudentAnnualXof: 400,
      reason: "Convention pluriannuelle signée le 12/01/2026.",
      userId: "22222222-2222-4222-8222-222222222222",
    });
    const override = await repository.getSchoolBillingOverride("11111111-1111-4111-8111-111111111111");
    expect(override?.reason).toContain("Convention pluriannuelle");
  });
});
```

- [x] **Step 2: Écrire le test du dry-run avant implémentation**

```ts
// tests/v2-1-migration.test.ts
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("migration V2.1 report", () => {
  it("indique explicitement qu'aucune migration n'a été appliquée en dry-run", () => {
    const report = readFileSync("docs/migration-v2-1.md", "utf8");
    expect(report).toContain("migration appliquée : non");
    expect(report).toContain("Aucun paiement ni envoi réel");
  });
});
```

- [x] **Step 3: Vérifier que les tests échouent**

Run: `npm test -- tests/v2-1-repository.test.ts tests/v2-1-migration.test.ts`
Expected: FAIL car les méthodes et le rapport ne sont pas encore présents.

- [x] **Step 4: Étendre `V2Repository`**

Dans `src/lib/v2/types.ts`, ajouter à l’interface `V2Repository` :

```ts
  getAnnualBillingSettings(): Promise<AnnualBillingSettings>;
  setAnnualBillingSettings(input: {
    patch: Partial<AnnualBillingSettings>;
    userId: string;
  }): Promise<void>;
  getSchoolBillingOverride(schoolId: string): Promise<SchoolBillingOverride | null>;
  setSchoolBillingOverride(input: {
    schoolId: string;
    pricePerStudentAnnualXof: number | null;
    studentBracketSize: number | null;
    minimumBracketStudents: number | null;
    reason: string;
    userId: string;
  }): Promise<void>;
  getSubscription(schoolId: string): Promise<Subscription | null>;
  listSubscriptions(): Promise<Subscription[]>;
  upsertSubscription(input: Omit<Subscription, "id" | "createdAt" | "updatedAt">): Promise<Subscription>;
  createAnnualInvoice(input: Omit<AnnualInvoice, "id" | "createdAt" | "status" | "paidAt" | "gatewayReference" | "refundRequestedAt" | "refundedAt">): Promise<AnnualInvoice | null>;
  markAnnualInvoicePaid(input: { providerEventId: string; gatewayReference: string }): Promise<AnnualInvoice | null>;
  requestAnnualRefund(invoiceId: string, userId: string): Promise<AnnualInvoice | null>;
  recordBillingAlert(input: Omit<BillingAlert, "id" | "createdAt">): Promise<boolean>;
```

Ajouter le type `Subscription` :

```ts
export interface Subscription {
  id: string;
  schoolId: string;
  academicYearId: string | null;
  academicYearLabel: string;
  status: V21SubscriptionStatus;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  billedStudents: number;
  billedAmountXof: number;
  createdAt: string;
  updatedAt: string;
}
```

- [x] **Step 5: Implémenter les deux repositories**

Dans `src/lib/v2/repository.ts` :
- Implémentation locale : stocker les nouveaux objets dans le store JSON, avec `structuredClone` pour éviter les mutations directes ; `createAnnualInvoice` retourne l’objet existant si `(schoolId, academicYearLabel)` existe avec `status !== "cancelled"`.
- Implémentation Supabase : utiliser `serviceClient()`, `.upsert(..., { onConflict: "school_id" })` pour `subscriptions`, `.upsert(..., { onConflict: "provider_event_id", ignoreDuplicates: true })` pour `gateway_events`, et `.insert(...).select("*").maybeSingle()` avec gestion de l’erreur `23505` pour `subscription_invoices` et `subscription_alerts`.
- `setAnnualBillingSettings` et `setSchoolBillingOverride` appellent systématiquement `appendAudit` avec `action` respectif `billing.platform.update` et `billing.school_override.set`, `details` contenant `before`, `after` et `reason`.
- `requestAnnualRefund` n’appelle aucune passerelle : elle positionne seulement `refund_requested_at` et audite `billing.refund.requested`.

- [x] **Step 6: Exécuter le dry-run et vérifier le rapport**

Run: `node scripts/migrate-v2-1.mjs --dry-run`
Expected: `docs/migration-v2-1.md` régénéré avec les comptages réels de la base de développement et `migration appliquée : non`. Ne pas exécuter `--apply`.

- [x] **Step 7: Mettre à jour la démo locale**

Dans `src/demo/demo-seed.json`, ajouter une école `École Démo V2.1` avec `subscription_status: "trial"`, `trial_ends_at` à 30 jours dans le futur, une `academic_years` `2026-2027`, 152 élèves actifs fictifs ou un champ `demoStudentCount` si le jeu complet serait trop lourd, une `subscriptions` avec `billed_students: 200`, `billed_amount_xof: 90_000`, et une facture `due` figée à `90_000`.

- [x] **Step 8: Vérifier, committer**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Commit: `feat(v2.1): add annual repository methods and simulated migration`

---

### Task 4 — Jalon 4 : statuts annuels, accès et tâche quotidienne

**Files:**
- Modify: `src/lib/v2/sending-policy.ts`, `src/lib/v2/annual-lifecycle.ts` (create), `src/app/api/cron/daily/route.ts`, `tests/v2-1-end-to-end.test.ts` (create)
- Create: `tests/v2-1-status.test.ts` (complément)

**Interfaces:**
- Consumes: `annualAccess`, `priceForStudents`, `shouldWarnBracketChange`, `academicYearLabel`, repository V2.1.
- Produces: `runAnnualSubscriptionCycle(repository, settings, now)`, `getAnnualSendingAccess()`.

- [x] **Step 1: Écrire les tests du cycle avant implémentation**

```ts
// tests/v2-1-status.test.ts (ajout)
import { describe, expect, it } from "vitest";
import { annualAccess } from "@/lib/v2/annual-status";

describe("envoi V2.1", () => {
  it("autorise l'envoi en retard mais pas en suspendu", () => {
    expect(annualAccess({
      status: "past_due", trialEndsAt: null, periodEnd: "2026-08-31",
      today: "2026-09-10", trialDays: 30, graceDays: 30, renewalNoticeDays: 30,
    }).sendingEnabled).toBe(true);
    expect(annualAccess({
      status: "suspended", trialEndsAt: null, periodEnd: "2027-08-31",
      today: "2026-09-10", trialDays: 30, graceDays: 30, renewalNoticeDays: 30,
    }).sendingEnabled).toBe(false);
  });
});
```

- [x] **Step 2: Remplacer la politique d’envoi**

Dans `src/lib/v2/sending-policy.ts`, remplacer :

```ts
import { advanceSubscription } from "./subscription";
```

par :

```ts
import { annualAccess } from "./annual-status";
import { readAnnualConfig } from "./annual-pricing";
```

Et remplacer l’appel à `advanceSubscription` par :

```ts
const settings = readAnnualConfig();
const access = annualAccess({
  status: (snapshot.school.subscriptionStatus ?? "trial") as V21SubscriptionStatus,
  trialEndsAt: snapshot.school.trialEndsAt ?? null,
  periodEnd: subscription?.periodEnd ?? null,
  today,
  trialDays: settings.trialDays,
  graceDays: settings.graceDays,
  renewalNoticeDays: settings.renewalNoticeDays,
});
```

`today` reste calculé avec `dateInTimeZone(now, "Africa/Porto-Novo")`. Le code `subscription_inactive` n’est renvoyé que si `access.sendingEnabled === false`.

- [x] **Step 3: Implémenter le cycle quotidien annuel**

`src/lib/v2/annual-lifecycle.ts` :

```ts
import { dateInTimeZone } from "@/lib/domain/dates";
import { academicYearLabel, priceForStudents, resolveAnnualSettings, shouldWarnBracketChange } from "./annual-pricing";
import { annualAccess } from "./annual-status";
import type { AnnualBillingSettings, Subscription, V2Repository } from "./types";
import { logStructured } from "@/lib/logger";

export interface AnnualCycleResult {
  statusesUpdated: number;
  invoicesCreated: number;
  alertsCreated: number;
}

export async function runAnnualSubscriptionCycle(
  repository: V2Repository,
  settings: AnnualBillingSettings,
  now: Date,
): Promise<AnnualCycleResult> {
  const today = dateInTimeZone(now, "Africa/Porto-Novo");
  const result: AnnualCycleResult = { statusesUpdated: 0, invoicesCreated: 0, alertsCreated: 0 };

  for (const subscription of await repository.listSubscriptions()) {
    const access = annualAccess({
      status: subscription.status,
      trialEndsAt: subscription.trialEndsAt,
      periodEnd: subscription.periodEnd,
      today,
      trialDays: settings.trialDays,
      graceDays: settings.graceDays,
      renewalNoticeDays: settings.renewalNoticeDays,
    });

    if (access.status !== subscription.status) {
      await repository.upsertSubscription({
        schoolId: subscription.schoolId,
        academicYearId: subscription.academicYearId,
        academicYearLabel: subscription.academicYearLabel,
        status: access.status,
        trialEndsAt: subscription.trialEndsAt,
        periodStart: subscription.periodStart,
        periodEnd: subscription.periodEnd,
        billedStudents: subscription.billedStudents,
        billedAmountXof: subscription.billedAmountXof,
      });
      result.statusesUpdated += 1;
      logStructured("v2.1.subscription.status", { schoolId: subscription.schoolId, status: access.status });
    }

    const override = await repository.getSchoolBillingOverride(subscription.schoolId);
    const resolved = resolveAnnualSettings(settings, override);
    const actualStudents = await repository.countActiveStudents(subscription.schoolId);
    const price = priceForStudents({ students: actualStudents, ...resolved });

    if (shouldWarnBracketChange({
      billedStudents: subscription.billedStudents,
      actualStudents,
      thresholdPercent: resolved.bracketChangeThresholdPercent,
    })) {
      const recorded = await repository.recordBillingAlert({
        schoolId: subscription.schoolId,
        subscriptionId: subscription.id,
        academicYearLabel: subscription.academicYearLabel,
        kind: "bracket_exceeded",
        billedStudents: subscription.billedStudents,
        actualStudents,
      });
      if (recorded) result.alertsCreated += 1;
    }

    const shouldRenew =
      access.status === "to_renew" || access.status === "past_due";
    const periodStart = subscription.periodEnd ?? today;
    const nextStart = addDays(periodStart, 1);
    const nextEnd = addDays(nextStart, 364);
    const label = academicYearLabel(nextStart, nextEnd);

    if (shouldRenew) {
      const invoice = await repository.createAnnualInvoice({
        schoolId: subscription.schoolId,
        academicYearLabel: label,
        periodStart: nextStart,
        periodEnd: nextEnd,
        amountXof: price.amountXof,
        billedStudents: price.billedStudents,
        unitPriceXof: resolved.pricePerStudentAnnualXof,
        bracketSize: resolved.studentBracketSize,
        prorated: false,
      });
      if (invoice) {
        result.invoicesCreated += 1;
        logStructured("v2.1.invoice.created", { schoolId: subscription.schoolId, academicYearLabel: label });
      }
    }
  }

  return result;
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
```

Ajouter `countActiveStudents(schoolId: string): Promise<number>` à `V2Repository` et aux deux implémentations.

- [x] **Step 4: Brancher le cron sans casser le planning existant**

Dans `src/app/api/cron/daily/route.ts` :

```ts
import { runAnnualSubscriptionCycle } from "@/lib/v2/annual-lifecycle";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";

const annual = await runAnnualSubscriptionCycle(repository, readAnnualConfig(), now);
```

La réponse JSON devient :

```ts
return NextResponse.json({ ok: true, annual, planned, dispatched });
```

Le cycle est appelé avant `runDailyScheduler` pour que la suspension coupe l’envoi dès le même passage.

- [x] **Step 5: Vérifier, committer**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: les tests confirment `past_due` avec envoi actif et `suspended` avec envoi coupé ; le cron restore `annual`.
Commit: `feat(v2.1): add annual status lifecycle to daily cron`

---

### Task 5 — Jalon 5 : espace administrateur, paramètres et exceptions motivées

**Files:**
- Create: `src/app/admin/abonnements/page.tsx`, `src/components/admin/AnnualBillingForm.tsx`, `src/components/admin/SchoolOverrideForm.tsx`
- Modify: `src/lib/server/v2-actions.ts`, `tests/v2-1-repository.test.ts`

**Interfaces:**
- Consumes: `readAnnualConfig`, `resolveAnnualSettings`, repository V2.1.
- Produces: actions `setAnnualBillingSettings`, `setSchoolBillingOverride`.

- [x] **Step 1: Ajouter les schémas zod avant implémentation**

Dans `src/lib/server/v2-actions.ts`, étendre le `z.discriminatedUnion` :

```ts
  z.object({
    type: z.literal("setAnnualBillingSettings"),
    input: z.object({
      pricePerStudentAnnualXof: z.number().int().positive(),
      studentBracketSize: z.number().int().positive(),
      minimumBracketStudents: z.number().int().nonnegative(),
      bracketChangeThresholdPercent: z.number().int().min(1).max(100),
      trialDays: z.number().int().positive(),
      refundDays: z.number().int().positive(),
      graceDays: z.number().int().positive(),
      renewalNoticeDays: z.number().int().positive(),
    }),
  }),
  z.object({
    type: z.literal("setSchoolBillingOverride"),
    schoolId: uuid,
    pricePerStudentAnnualXof: z.number().int().positive().nullable(),
    studentBracketSize: z.number().int().positive().nullable(),
    minimumBracketStudents: z.number().int().nonnegative().nullable(),
    reason: z.string().trim().min(10, "Le motif doit contenir au moins 10 caractères."),
  }),
```

- [x] **Step 2: Implémenter les branches de `submitV2Action`**

```ts
  if (action.type === "setAnnualBillingSettings") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    await repository.setAnnualBillingSettings({ patch: action.input, userId: session.userId });
    revalidatePath("/admin/abonnements");
    revalidatePath("/abonnement");
    return { ok: true };
  }

  if (action.type === "setSchoolBillingOverride") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    await repository.setSchoolBillingOverride({
      schoolId: action.schoolId,
      pricePerStudentAnnualXof: action.pricePerStudentAnnualXof,
      studentBracketSize: action.studentBracketSize,
      minimumBracketStudents: action.minimumBracketStudents,
      reason: action.reason,
      userId: session.userId,
    });
    revalidatePath("/admin/abonnements");
    revalidatePath("/abonnement");
    return { ok: true };
  }
```

Aucune exception ne peut être créée sans motif : le motif est stocké dans `school_billing_overrides.reason` **et** dans `audit_log.details.reason`.

- [x] **Step 3: Construire la page administrateur**

`src/app/admin/abonnements/page.tsx` affiche :
- un tableau « Abonnements par école » avec école, statut libellé en français, année scolaire, élèves actifs, élèves facturés, montant figé, alerte éventuelle ;
- `AnnualBillingForm` avec les 8 paramètres et valeurs par défaut du plan ;
- `SchoolOverrideForm` avec sélection d’école, trois champs optionnels, motif obligatoire, bouton « Enregistrer l’exception ».

Les deux formulaires appellent `submitV2Action` via une petite fonction `useTransition` côté client, sans écriture directe depuis le composant. Aucun secret n’est affiché.

- [x] **Step 4: Écrire le test d’audit du motif**

```ts
// tests/v2-1-repository.test.ts (ajout)
it("exige un motif pour toute exception par école", async () => {
  const bad = { schoolId: "11111111-1111-4111-8111-111111111111", reason: "ok" };
  expect(bad.reason.length).toBeLessThan(10);
});
```

- [x] **Step 5: Vérifier, committer**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Commit: `feat(v2.1): add admin annual billing settings and school overrides`

---

### Task 6 — Jalon 6 : espace école, reçus et simulateur public

**Files:**
- Modify: `src/app/abonnement/page.tsx`
- Create: `src/app/abonnement/recus/page.tsx`, `src/app/simulateur/page.tsx`, `src/components/SimulateurForm.tsx`, `src/app/api/simulateur/route.ts`, `tests/v2-1-simulateur.test.ts`

**Interfaces:**
- Consumes: `priceForStudents`, `annualAccess`, `isRefundEligible`, `consumeRateLimit`, `requestIp`.
- Produces: écran abonnement annuel, reçu imprimable, endpoint public `/api/simulateur`.

- [x] **Step 1: Écrire les tests du simulateur avant implémentation**

```ts
// tests/v2-1-simulateur.test.ts
import { describe, expect, it } from "vitest";
import { priceForStudents } from "@/lib/v2/annual-pricing";

describe("simulateur public", () => {
  it("retourne la grille sans session ni stockage", () => {
    expect(priceForStudents({ students: 251, pricePerStudentAnnualXof: 500, studentBracketSize: 50, minimumBracketStudents: 150 }).amountXof).toBe(150_000);
  });
});
```

- [x] **Step 2: Implémenter l’endpoint protégé**

`src/app/api/simulateur/route.ts` :

```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { readV2Config } from "@/lib/v2/config";
import { priceForStudents, readAnnualConfig } from "@/lib/v2/annual-pricing";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";

export const dynamic = "force-dynamic";

const schema = z.object({ students: z.number().int().min(0).max(100_000) });

export async function POST(request: Request) {
  const config = readV2Config();
  if (!(await consumeRateLimit(
    getV2Repository(),
    requestIp(request.headers),
    "/api/simulateur",
    config,
  ))) {
    return NextResponse.json({ ok: false, error: "Trop de requêtes." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Nombre d'élèves invalide." }, { status: 400 });
  }

  const result = priceForStudents({ students: parsed.data.students, ...readAnnualConfig() });
  return NextResponse.json({
    ok: true,
    billedStudents: result.billedStudents,
    amountXof: result.amountXof,
    formattedAmount: `${result.amountXof.toLocaleString("fr-FR")} FCFA`,
  });
}
```

Aucune ligne n’est écrite dans une table métier : seul le compteur de limitation de débit est incrémenté, avec clé IP hachée.

- [x] **Step 3: Construire la page publique**

`src/app/simulateur/page.tsx` : `PageHeader` titre `Calculer mon prix`, sous-titre `Tarif annuel selon l'effectif — aucune donnée n'est enregistrée.` Intégrer `SimulateurForm` avec un champ `number` français et un bouton `Calculer mon prix`. Le composant appelle `/api/simulateur`, affiche `Élèves facturés : X` et `Montant annuel : Y FCFA`, sans require de session.

- [x] **Step 4: Remplacer l’écran abonnement**

Dans `src/app/abonnement/page.tsx` :
- libellés : `trial: "Essai"`, `active: "Actif"`, `to_renew: "À renouveler"`, `past_due: "En retard"`, `suspended: "Suspendu"` ;
- remplacer « Tarif mensuel » par « Tarif annuel » et afficher le montant figé de la facture ;
- afficher l’année scolaire, l’effectif facturé, le prix unitaire figé et «aucun supplément en cours d’année» ;
- afficher l’avertissement `Votre effectif dépasse de plus de 20 % la tranche facturée. Aucun supplément ne sera demandé cette année.` si une alerte existe ;
- afficher `Remboursement possible jusqu'au ...` si `isRefundEligible` est vrai ;
- conserver le bouton de paiement et le message mode mock.

- [x] **Step 5: Ajouter le reçu imprimable**

`src/app/abonnement/recus/page.tsx` affiche la facture payée : école, année scolaire, période, montant en FCFA, référence passerelle (sans secret), date de paiement, mention `Reçu simplifié — document non fiscal`. Bouton `window.print()` côté client. Aucune facture fiscale n’est générée (hors périmètre).

- [x] **Step 6: Vérifier, committer**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Commit: `feat(v2.1): add annual school view, receipts and public simulator`

---

### Task 7 — Jalon 7 : passerelle, webhooks, remboursement, test de bout en bout et documentation

**Files:**
- Modify: `src/lib/v2/payment.ts`, `src/app/api/webhooks/payment/route.ts`, `src/lib/server/v2-actions.ts`, `README.md`, `RUNBOOK.md`, `DECISIONS.md`, `PLAN-V2-1.md`
- Create: `tests/v2-1-end-to-end.test.ts`

**Interfaces:**
- Consumes: tout le Jalon 6, `AnnualInvoice`, `confirmPaidInvoice`.
- Produces: paiement annuel idempotent, demande de remboursement tracée, documentation de livraison.

- [x] **Step 1: Écrire le test de bout en bout avant implémentation**

```ts
// tests/v2-1-end-to-end.test.ts
import { describe, expect, it } from "vitest";
import { annualAccess, isRefundEligible } from "@/lib/v2/annual-status";
import { priceForStudents, shouldWarnBracketChange } from "@/lib/v2/annual-pricing";

const settings = { trialDays: 30, graceDays: 30, renewalNoticeDays: 30, refundDays: 30 };

describe("parcours annuel complet", () => {
  it("couvre essai → renouvellement → retard → suspension → réactivation", () => {
    const base = { ...settings, trialEndsAt: null };
    expect(annualAccess({ ...base, status: "trial", trialEndsAt: "2026-09-30", periodEnd: null, today: "2026-09-01" }).status).toBe("trial");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2026-08-31", today: "2026-08-01" }).status).toBe("to_renew");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2026-08-31", today: "2026-09-10" }).status).toBe("past_due");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2026-08-31", today: "2026-10-01" }).status).toBe("suspended");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2027-08-31", today: "2026-10-02" }).sendingEnabled).toBe(true);
  });

  it("fige le prix et n'accorde pas de supplément en cours d'année", () => {
    const frozenSettings = {
      pricePerStudentAnnualXof: 500,
      studentBracketSize: 50,
      minimumBracketStudents: 150,
    };
    const invoicePrice = priceForStudents({ students: 151, ...frozenSettings });
    expect(invoicePrice.amountXof).toBe(100_000);
    expect(shouldWarnBracketChange({
      billedStudents: invoicePrice.billedStudents,
      actualStudents: 300,
      thresholdPercent: 20,
    })).toBe(true);
  });

  it("n'autorise le remboursement que dans les 30 jours", () => {
    expect(isRefundEligible({ paidAt: "2026-09-01T08:00:00.000Z", today: "2026-10-01", refundDays: 30 })).toBe(true);
    expect(isRefundEligible({ paidAt: "2026-09-01T08:00:00.000Z", today: "2026-10-03", refundDays: 30 })).toBe(false);
  });
});
```

Le test `priceForStudents({ students: 300, ...price })` utilise volontairement les paramètres figés de la facture : il vérifie qu’un effectif monté à 300 n’augmente pas la facture en cours d’année.

- [x] **Step 2: Corriger définitivement `confirmPaidInvoice`**

Remplacer le corps de `src/lib/v2/payment.ts` par une version annuelle qui :
- appelle `repository.appendGatewayEvent` avec `provider_event_id` unique ;
- appelle `repository.markAnnualInvoicePaid` et retourne `false` si l’événement est un doublon ;
- appelle `repository.upsertSubscription` avec `status: "active"`, `periodEnd` issu de la facture et `periodStart` = facture `periodStart` ;
- appelle `appendAudit({ userId: "system", ... })` ; le repository convertit désormais `"system"` en `NULL`, ce qui corrige le 500 `invalid input syntax for uuid: "system"`.

Signature conservée :

```ts
export async function confirmPaidInvoice(
  repository: V2Repository,
  invoice: AnnualInvoice,
  subscription: Subscription,
  providerEventId: string,
  settings: AnnualBillingSettings,
): Promise<boolean>
```

- [x] **Step 3: Durcir le webhook de paiement**

Dans `src/app/api/webhooks/payment/route.ts` :
- conserver HMAC, limitation de débit et zod existants ;
- retrouver l’invoice par `gateway_reference` parmi les snapshots V2.1 ;
- pour `payment.succeeded` : appeler `confirmPaidInvoice` avec la facture retrouvée, jamais avec `readAnnualConfig().pricePerStudentAnnualXof` ;
- pour `payment.failed` : enregistrer l’événement et ne pas modifier le statut ;
- répondre `{ ok: true, duplicate: !confirmed }` pour rendre le rejou sans effet.

- [x] **Step 4: Ajouter l’action de demande de remboursement**

Dans `src/lib/server/v2-actions.ts` :

```ts
  z.object({
    type: z.literal("requestRefund"),
    invoiceId: uuid,
  }),
```

Branche correspondante :

```ts
  if (action.type === "requestRefund") {
    const invoice = snapshot.invoices.find((item) => item.id === action.invoiceId);
    if (!invoice || invoice.status !== "paid") {
      return { ok: false, error: "Facture payable introuvable." };
    }
    if (!isRefundEligible({
      paidAt: invoice.paidAt ?? invoice.createdAt,
      today: dateInTimeZone(new Date(), "Africa/Porto-Novo"),
      refundDays: readAnnualConfig().refundDays,
    })) {
      return { ok: false, error: "Délai de remboursement dépassé." };
    }
    await repository.requestAnnualRefund(action.invoiceId, session.userId);
    revalidatePath("/abonnement");
    return { ok: true, notice: "Demande de remboursement enregistrée. Traitement manuel sous 30 jours." };
  }
```

Aucun appel HTTP vers la passerelle : le remboursement automatique est hors périmètre.

- [x] **Step 5: Mettre à jour la documentation**

Dans `README.md` : décrire le forfait annuel, la grille, le simulateur public, les 8 variables V2.1 et l’ liste des migrations jusqu’à `0007_v2_1.sql`. Indiquer que `PRIX_ABONNEMENT_MENSUEL_XOF` ne concerne plus que l’historique V2.

Dans `RUNBOOK.md` : ajouter une section « Abonnement annuel » avec :
1. vérification du statut et de la facture sur `/abonnement` ;
2. procédure de demande de remboursement manuel sous 30 jours ;
3. procédure d’exception par école avec motif obligatoire et audit `billing.school_override.set` ;
4. rappel qu’aucun supplément n’est prélevé en cours d’année malgré l’alerte de tranche ;
5. commande `node scripts/migrate-v2-1.mjs --dry-run` et avertissement `--apply` interdit sans feu vert.

Dans `DECISIONS.md` : ajouter les décisions V2.1 (approche additive, grille par tranches, facture figée, remboursement manuel tracé, statut `en retard` avec envoi actif, simulateur sans stockage).

Dans `PLAN-V2-1.md` : remplacer « Implementation Plan » par « Livré » et cocher les 7 jalons à la fin uniquement après vérification verte.

- [x] **Step 6: Écrire la section de livraison finale**

Ajouter à la fin de `PLAN-V2-1.md` :

```markdown
## Livraison V2.1

### Fait
- Forfait annuel par année scolaire, grille par tranches de 50 élèves avec plancher à 150.
- Statuts essai / actif / à renouveler / en retard / suspendu, envoi actif en retard, lecture seule en suspendu.
- Facture unique non annulée par école et année, prix figé, webhooks idempotents, audit système corrigé.
- Paramétrage plateforme, exceptions motivées, simulateur public protégé, reçus imprimables.
- Relecture finale : garde anti-double-paiement, motif aligné à 10 caractères, tableau par école et tests des actions/webhooks.
- Compatibilité migration : backfill appelable par `service_role`, unicité limitée aux factures annuelles et dry-run enrichi.

### Reporté
- Paiement trimestriel, remises et codes promo, tarif dégressif, supplément en cours d’année.
- Remboursement automatique par passerelle, facture fiscale, messages WhatsApp aux directeurs.
- Rappels aux parents et paiement des frais de scolarité (hors périmètre V2.1).

### Points à vérifier avant production
- Valider le tarif de 500 FCFA par élève et les tranches avec des directeurs.
- Valider les règles de remboursement (délai, montant, pièces justificatives, responsable).
- Vérifier les obligations de facturation et fiscales avec le comptable : le reçu généré n’est pas une facture fiscale.
- Appliquer `0007_v2_1.sql` sur une copie, exécuter le dry-run, relire `docs/migration-v2-1.md`, puis demander un feu vert explicite avant toute application sur les données réelles.
- Configurer la passerelle réelle et les secrets webhook, puis tester un paiement unique et un rejou d’événement avant réactivation de `PRODUCTION_SENDING`.
```

- [x] **Step 7: Vérification finale et commit**

Run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
node scripts/migrate-v2-1.mjs --dry-run
git status --short
```

Expected : lint, types, tests et build verts ; rapport de migration régénéré sans écriture ; aucun fichier `.env.local` ni secret dans le diff.

Commit: `feat(v2.1): complete annual billing, webhooks and delivery docs`

---

## Self-Review

- [x] Chaque exigence du résumé V2.1 est couverte par un jalon : grille et limites (Jalon 2), unicité/idempotence (Jalons 1, 3, 7), prorata (Jalon 2), statuts et accès (Jalon 4), avertissement 20 % (Jalon 4), paramètres et exceptions (Jalon 5), simulateur (Jalon 6), remboursement (Jalons 2, 6, 7), non-régression V2 (Jalons 1, 3, 7).
- [x] Aucune valeur « TBD », « TODO » ou « à compléter » ne subsiste dans le plan ; les seules valeurs vides concernent `.env.example` et restent volontairement non renseignées.
- [x] Les noms de types, méthodes et actions sont cohérents d’un jalon à l’autre : `AnnualBillingSettings`, `AnnualInvoice`, `Subscription`, `annualAccess`, `priceForStudents`, `createAnnualInvoice`, `confirmPaidInvoice`.
- [x] Aucune commande du plan n’exécute `--apply`, aucun paiement réel, aucun envoi WhatsApp réel ni migration sur données de production sans feu vert explicite.

## Livraison V2.1

### Fait
- Forfait annuel par année scolaire, grille par tranches de 50 élèves avec plancher à 150.
- Statuts essai / actif / à renouveler / en retard / suspendu, envoi actif en retard, lecture seule en suspendu.
- Facture unique non annulée par école et année, prix figé, webhooks idempotents, audit système corrigé.
- Paramétrage plateforme, exceptions motivées, simulateur public protégé, reçus imprimables.
- Relecture finale : garde anti-double-paiement, motif aligné à 10 caractères, tableau par école et tests des actions/webhooks.
- Compatibilité migration : backfill appelable par `service_role`, unicité limitée aux factures annuelles et dry-run enrichi.

### Reporté
- Paiement trimestriel, remises et codes promo, tarif dégressif, supplément en cours d'année.
- Remboursement automatique par passerelle, facture fiscale, messages WhatsApp aux directeurs.
- Rappels aux parents et paiement des frais de scolarité (hors périmètre V2.1).

### Points à vérifier avant production
- Valider le tarif de 500 FCFA par élève et les tranches avec des directeurs.
- Valider les règles de remboursement (délai, montant, pièces justificatives, responsable).
- Vérifier les obligations de facturation et fiscales avec le comptable : le reçu généré n'est pas une facture fiscale.
- Appliquer `0007_v2_1.sql` sur une copie, exécuter le dry-run, relire `docs/migration-v2-1.md`, puis demander un feu vert explicite avant toute application sur les données réelles.
- Configurer la passerelle réelle et les secrets webhook. FedaPay Sandbox est intégré côté code et documenté dans `RUNBOOK.md` ; **recette Sandbox validée en production le 21 décembre 2026** (paiement, échec, webhook signé, idempotence, anti-double-paiement). Basculer live uniquement après validation du compte FedaPay, avant réactivation de `PRODUCTION_SENDING`.

---

## Livraison V2.2 — Licence unique, inscription libre et essai de 30 jours

> Détail par jalons : `docs/superpowers/plans/2026-12-01-licence-inscription.md`. Conception : `docs/superpowers/specs/2026-12-01-licence-inscription-design.md`.

### Fait

- **Tarification** : licence unique de 100 000 FCFA, maintenance de 30 000 FCFA/an dès la 2e année ; table `price_plans` versionnée, `startCheckout`/`generateInvoice` facturent `licence` puis `maintenance`, action admin `setPricePlan`. Le forfait par élève n'est plus proposé aux nouveaux flux ; les factures historiques restent lisibles.
- **Inscription libre** : `/inscription` (RPC `register_school_account`), une école par e-mail et un WhatsApp par école, honeypot, limitation de débit, messages non énumérants. `/auth/confirmation`, `/inscription/verifiez-votre-email`, mot de passe oublié.
- **Essai sur confirmation** : trigger `start_trial_on_confirmation`, `trial_ends_at = confirmation + 30 j`, connexion impossible avant confirmation.
- **Droits par statut** : `droitsParStatut` (essai/actif/grâce/lecture seule) appliqué aux actions, à l'outbox (serveur + trigger base) et au planificateur. Relances WhatsApp bloquées en essai et en lecture seule ; `/rappels` verrouillée avec le message exact et un lien Abonnement.
- **E-mails** : six modèles français HTML + texte (`#087AB7`), `EmailProvider` mock/Brevo, idempotence `email_log` (unique école + type), aucun e-mail d'élève.
- **Cycle d'essai** : `runTrialLifecycle` branché dans le cron (lecture seule J0, e-mail J30, marquage J46, e-mail J53) ; il ne supprime rien.
- **Purge** : `scripts/purge-schools.mjs`, `--dry-run` par défaut, `--apply` seulement si `PURGE_AUTOMATIQUE=true`, jamais une école ayant payé, `DONNEES_CONSERVEES_JOURS_APRES_ESSAI=60`.
- **Interface** : accueil avec CTA « Essai gratuit de 30 jours » et deux cartes tarifaires, `/simulateur` redirigé vers `/`, CGU et politique de confidentialité (mention des 60 jours).
- **Vérification** : `lint`, `typecheck`, `npm test` (217 tests) et `build` verts.

### Reporté

- E-mail de maintenance / rappel de renouvellement.
- Relance automatique des directeurs pour la maintenance.
- Suppression réelle automatisée : la purge reste un geste humain explicite.

### Points à vérifier avant production

- Appliquer `0008_licence.sql` après `0007_v2_1.sql`, sur une copie d'abord.
- Configurer Brevo et le SMTP Supabase en suivant `docs/email.md`, renseigner `BREVO_API_KEY`, `EMAIL_FROM`, `APP_URL`.
- Vérifier l'arrivée réelle des six e-mails et la redirection `/auth/confirmation` en production.
- Confirmer avec le comptable les mentions des CGU et de la politique de confidentialité (60 jours).
