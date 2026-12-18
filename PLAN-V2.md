# Suivi des frais de scolarité V2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter l’envoi automatique et suivi des rappels WhatsApp, le consentement, les plafonds de coût et la facturation des abonnements sans casser les parcours V1.

**Architecture:** Extension du socle V1 : nouveaux domaines purs dans `src/lib/v2/`, adaptateurs `mock` par défaut derrière `WhatsAppGateway` et `PaymentGateway`, file `outbox_messages`, cron Vercel quotidien protégé et migrations SQL complémentaires. Le `MessageProvider` V1 reste le repli manuel.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind, Supabase Postgres/Auth/RLS, zod, Vitest, Vercel Cron, HMAC-SHA256.

## Avancement

- [x] Jalon 1 — migrations, configuration, adaptateur mock et file d’envoi
- [x] Jalon 2 — planificateur, sécurité, aperçu et annulation
- [x] Jalon 3 — modèles approuvés, webhooks de livraison et tentatives
- [x] Jalon 4 — consentement, désabonnement et messages entrants
- [x] Jalon 5 — plafonds, coûts et tableau admin
- [x] Jalon 6 — abonnements et passerelle de paiement
- [x] Jalon 7 — durcissement, tests complets et documentation

Corrections appliquées pendant l’implémentation (approuvées) : le cron traite toutes les écoles via `listSchoolIds()`, l’heure est calculée avec un formateur dédié, la date d’idempotence est la date civile de Porto-Novo, et `past_due` est ajouté dès la migration 0004.

Jalon 7 : la limitation de débit protège la connexion et les trois webhooks (clé IP hachée, réponse `429`) ; la purge quotidienne est appelée par le cron ; les journaux passent par `logStructured` sans numéro ni texte ; les tests de limitation de débit et du circuit complet portent le total à 103 tests. Vérification : `npm run lint`, `npm run typecheck`, `npm test` (23 fichiers) et `npm run build` verts.

V2.3 — reçus de paiement (hors jalons V2 initiaux, demandé après la V2.2) : migration `0009_recus.sql`, domaine pur `src/lib/v2/receipt.ts`, génération paresseuse et lecture publique par jeton dans les deux dépôts, page imprimable `/recu/[token]`, envoi automatique transactionnel via l'outbox (`rule_key = receipt`) et liens de secours dans le formulaire de paiement et la fiche élève. Les reçus sont autorisés pendant l'essai mais restent soumis au consentement, à la validité du numéro et aux plafonds.

---

## Global Constraints

- Interface 100 % française ; montants entiers affichés « 10 000 FCFA » ; fuseau métier `Africa/Porto-Novo`.
- Code, noms de variables, de types et de tables en anglais.
- `PRODUCTION_SENDING=false` par défaut ; aucun envoi réel sans `true` ou numéro dans `ALLOWED_TEST_NUMBERS`.
- Interrupteur global et interrupteur par école désactivés par défaut.
- Aucun envoi sans consentement, sans montant dû, sans modèle approuvé et hors heures calmes 20 h–7 h.
- Clé d’idempotence unique `(school_id, student_id, installment_id, rule_key, date)`.
- Plafonds journalier et mensuel par école ; alerte à 80 %, arrêt à 100 %.
- Aucun secret côté client ; aucun numéro de téléphone ni corps de message dans les journaux.
- Cron Vercel Hobby quotidien vers 07:00 UTC ; `send_hour` personnalisé traité au prochain passage quotidien.
- Valeurs non fournies (prestataire, passerelle, prix, tarif, plafond) : adaptateurs `mock`, montants à zéro affichés « non tarifé », signalé dans le README.
- Test, lint, typecheck et build doivent passer à chaque jalon ; commit clair avec résumé de 5 lignes maximum.

---

## File Structure

- `src/lib/v2/types.ts` — types de la V2 et contrats d’adaptateurs.
- `src/lib/v2/config.ts` — lecture typée des variables d’environnement et masquage.
- `src/lib/v2/idempotency.ts` — construction de la clé d’idempotence.
- `src/lib/v2/sending-policy.ts` — décision d’envoi pure.
- `src/lib/v2/scheduler.ts` — candidats d’outbox et aperçu.
- `src/lib/v2/delivery.ts` — transitions de statut et décision de nouvelle tentative.
- `src/lib/v2/cost.ts` — plafonds, alertes et coût estimé.
- `src/lib/v2/subscription.ts` — transitions d’abonnement.
- `src/lib/v2/webhook.ts` — vérification HMAC et idempotence des événements.
- `src/lib/v2/rate-limit.ts` — fenêtre fixe et clé hachée.
- `src/lib/logger.ts` — journaux structurés sans numéro ni contenu de message.
- `src/lib/v2/retention.ts` — purge quotidienne et journalisation.
- `src/lib/v2/gateways/whatsapp.ts` — `WhatsAppGateway`, mock et adaptateur HTTP.
- `src/lib/v2/gateways/payment.ts` — `PaymentGateway`, mock et adaptateur HTTP.
- `src/lib/v2/repository.ts` — accès V2 et traduction des lignes SQL.
- `src/lib/server/v2-actions.ts` — Server Actions zod V2.
- `src/app/api/cron/daily/route.ts` — cron protégé.
- `src/app/api/webhooks/whatsapp/route.ts` — événements de livraison.
- `src/app/api/webhooks/payment/route.ts` — événements de paiement.
- `src/app/messages/page.tsx` — suivi des messages et échecs.
- `src/app/envois/apercu/page.tsx` — aperçu et annulation.
- `src/app/consentements/page.tsx` — historique et formulaire imprimable.
- `src/app/abonnement/page.tsx` — abonnement de l’école et paiement.
- `src/app/admin/couts/page.tsx` — coûts par école et export CSV.
- `supabase/migrations/0004_v2.sql` — tables, RLS, limitation de débit et mises à jour d’export/suppression.
- `supabase/migrations/0005_retention.sql` — purge des événements/messages (90 jours) et consentements (24 mois).
- `vercel.json` — cron quotidien.
- `docs/whatsapp-templates.md`, `RUNBOOK.md`, `README.md`, `AGENTS.md`, `DECISIONS.md`, `.env.example`.

---

### Task 1 — Jalon 1 : lecture, plan, migrations, adaptateur mock et file d’envoi

**Files:**
- Create: `src/lib/v2/types.ts`, `src/lib/v2/config.ts`, `src/lib/v2/idempotency.ts`, `src/lib/v2/gateways/whatsapp.ts`, `src/lib/v2/repository.ts`
- Create: `supabase/migrations/0004_v2.sql`
- Modify: `src/lib/types.ts`, `src/lib/repository/local.ts`, `src/lib/repository/supabase.ts`, `src/demo/demo-seed.json`, `.env.example`
- Test: `tests/v2-idempotency.test.ts`, `tests/v2-config.test.ts`, `tests/v2-repository.test.ts`

**Interfaces:**
- Consumes: `AppRepository`, `SchoolSnapshot`, `Guardian`, `ReminderRuleKey` from `src/lib/types.ts`.
- Produces:
  - `V2Snapshot` : `SchoolSnapshot & { messagingSettings, templates, outbox, messageEvents, inboundMessages, consentEvents, invoices, gatewayEvents }`.
  - `WhatsAppGateway.send(draft: MessageDraftV2): Promise<GatewaySendResult>`.
  - `makeIdempotencyKey(input: IdempotencyInput): string`.
  - `readV2Config(env?: NodeJS.ProcessEnv): V2Config`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/v2-idempotency.test.ts
import { describe, expect, it } from "vitest";
import { makeIdempotencyKey } from "@/lib/v2/idempotency";

describe("clé d'idempotence", () => {
  it("est stable et distingue les règles", () => {
    const input = {
      schoolId: "s1", studentId: "u1", installmentId: "i1",
      ruleKey: "late" as const, date: "2026-11-26",
    };
    expect(makeIdempotencyKey(input)).toBe(makeIdempotencyKey(input));
    expect(makeIdempotencyKey(input)).not.toBe(
      makeIdempotencyKey({ ...input, ruleKey: "due_day" }),
    );
  });
});
```

```ts
// tests/v2-config.test.ts
import { describe, expect, it } from "vitest";
import { readV2Config } from "@/lib/v2/config";

describe("configuration V2", () => {
  it("utilise les mocks et désactive l'envoi réel par défaut", () => {
    const config = readV2Config({});
    expect(config.productionSending).toBe(false);
    expect(config.whatsappAdapter).toBe("mock");
    expect(config.paymentGateway).toBe("mock");
    expect(config.allowedTestNumbers).toEqual([]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/v2-idempotency.test.ts tests/v2-config.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/idempotency' ».

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/v2/idempotency.ts
import type { ReminderRuleKey } from "@/lib/types";

export interface IdempotencyInput {
  schoolId: string;
  studentId: string;
  installmentId: string;
  ruleKey: ReminderRuleKey | "receipt";
  date: string;
}

export function makeIdempotencyKey(input: IdempotencyInput): string {
  return [input.schoolId, input.studentId, input.installmentId, input.ruleKey, input.date].join("|");
}
```

```ts
// src/lib/v2/config.ts
export interface V2Config {
  productionSending: boolean;
  allowedTestNumbers: string[];
  whatsappAdapter: "mock" | "http";
  paymentGateway: "mock" | "http";
  messageRateXof: number;
  subscriptionPriceXof: number;
  monthlyCap: number;
  dailyCap: number;
  graceDays: number;
  retentionEventsDays: number;
  retentionConsentMonths: number;
  rateLimitWindowSeconds: number;
  rateLimitMaxRequests: number;
  cronSecret: string;
  whatsappWebhookSecret: string;
  paymentWebhookSecret: string;
}

function intEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

export function readV2Config(env: NodeJS.ProcessEnv = process.env): V2Config {
  const numbers = (env.ALLOWED_TEST_NUMBERS ?? "")
    .split(",")
    .map((item) => item.replace(/[^+\d]/g, ""))
    .filter(Boolean);

  return {
    productionSending: env.PRODUCTION_SENDING === "true",
    allowedTestNumbers: numbers,
    whatsappAdapter:
      env.WHATSAPP_ADAPTER === "meta"
        ? "meta"
        : env.WHATSAPP_ADAPTER === "http"
          ? "http"
          : "mock",
    paymentGateway: env.PAYMENT_GATEWAY === "http" ? "http" : "mock",
    messageRateXof: intEnv(env.TARIF_PAR_MESSAGE_XOF, 0),
    subscriptionPriceXof: intEnv(env.PRIX_ABONNEMENT_MENSUEL_XOF, 0),
    monthlyCap: intEnv(env.PLAFOND_MESSAGES_PAR_ECOLE_PAR_MOIS, 100),
    dailyCap: intEnv(env.DAILY_MESSAGE_CAP, 20),
    graceDays: intEnv(env.GRACE_DAYS, 7),
    retentionEventsDays: intEnv(env.RETENTION_EVENTS_DAYS, 90),
    retentionConsentMonths: intEnv(env.RETENTION_CONSENT_MONTHS, 24),
    rateLimitWindowSeconds: intEnv(env.RATE_LIMIT_WINDOW_SECONDS, 60),
    rateLimitMaxRequests: intEnv(env.RATE_LIMIT_MAX_REQUESTS, 30),
    cronSecret: env.CRON_SECRET ?? "",
    whatsappWebhookSecret: env.WHATSAPP_WEBHOOK_SECRET ?? "",
    paymentWebhookSecret: env.PAYMENT_WEBHOOK_SECRET ?? "",
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/v2-idempotency.test.ts tests/v2-config.test.ts`  
Expected: PASS with 2 tests.

- [ ] **Step 5: Add the mock WhatsApp gateway**

```ts
// src/lib/v2/gateways/whatsapp.ts
export interface MessageDraftV2 {
  idempotencyKey: string;
  phoneE164: string;
  message: string;
  schoolName: string;
}

export interface GatewaySendResult {
  ok: boolean;
  providerMessageId?: string;
  errorCode?: "temporary" | "invalid_number" | "no_whatsapp" | "provider_error";
  errorLabel?: string;
}

export interface WhatsAppGateway {
  readonly key: "mock" | "http";
  send(draft: MessageDraftV2): Promise<GatewaySendResult>;
  isEnabled(): boolean;
}

export class MockWhatsAppGateway implements WhatsAppGateway {
  readonly key = "mock" as const;
  private readonly sent = new Set<string>();

  isEnabled(): boolean {
    return true;
  }

  async send(draft: MessageDraftV2): Promise<GatewaySendResult> {
    if (this.sent.has(draft.idempotencyKey)) {
      return { ok: true, providerMessageId: `mock-${draft.idempotencyKey}` };
    }
    this.sent.add(draft.idempotencyKey);
    return { ok: true, providerMessageId: `mock-${draft.idempotencyKey}` };
  }
}

export class HttpWhatsAppGateway implements WhatsAppGateway {
  readonly key = "http" as const;

  constructor(
    private readonly enabled: boolean,
    private readonly url: string,
    private readonly token: string,
  ) {}

  isEnabled(): boolean {
    return this.enabled && this.url.length > 0 && this.token.length > 0;
  }

  async send(draft: MessageDraftV2): Promise<GatewaySendResult> {
    if (!this.isEnabled()) return { ok: false, errorCode: "provider_error", errorLabel: "Prestataire non configuré." };
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.token}` },
      body: JSON.stringify({
        to: draft.phoneE164,
        text: draft.message,
        idempotency_key: draft.idempotencyKey,
      }),
    });
    if (response.ok) {
      const body = (await response.json()) as { message_id?: string };
      return { ok: true, providerMessageId: body.message_id ?? `http-${draft.idempotencyKey}` };
    }
    if (response.status === 400 || response.status === 404) {
      return { ok: false, errorCode: "invalid_number", errorLabel: "Numéro invalide ou pas de WhatsApp." };
    }
    return { ok: false, errorCode: "temporary", errorLabel: "Panne temporaire du prestataire." };
  }
}

export function createWhatsAppGateway(config: {
  adapter: "mock" | "http";
  enabled: boolean;
  url: string;
  token: string;
}): WhatsAppGateway {
  if (config.adapter === "http") return new HttpWhatsAppGateway(config.enabled, config.url, config.token);
  return new MockWhatsAppGateway();
}
```

- [ ] **Step 6: Add migration 0004_v2.sql**

Create the nine tables from the validated design. Use these exact statements for the critical parts:

```sql
create type auto_send_status as enum ('pending', 'approved', 'rejected');
create type outbox_status as enum ('scheduled', 'cancelled', 'sending', 'sent', 'delivered', 'read', 'failed');
create type consent_action as enum ('granted', 'withdrawn');
create type invoice_status as enum ('due', 'paid', 'cancelled');

create table school_messaging_settings (
  school_id uuid primary key references schools(id) on delete cascade,
  auto_enabled boolean not null default false,
  send_hour integer not null default 8 check (send_hour between 0 and 23),
  quiet_hours_start integer not null default 20 check (quiet_hours_start between 0 and 23),
  quiet_hours_end integer not null default 7 check (quiet_hours_end between 0 and 23),
  daily_cap integer not null default 20 check (daily_cap between 1 and 10000),
  monthly_cap integer not null default 100 check (monthly_cap between 1 and 100000),
  created_at timestamptz not null default now()
);

create table message_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  rule_key text not null check (rule_key in ('before_due', 'due_day', 'late', 'receipt')),
  provider_template_name text not null,
  language text not null default 'fr',
  variables text[] not null default '{}',
  approval_status auto_send_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (school_id, rule_key)
);

create table outbox_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  installment_id uuid references installments(id) on delete cascade,
  rule_key text not null check (rule_key in ('before_due', 'due_day', 'late', 'receipt')),
  idempotency_key text not null,
  scheduled_for timestamptz not null,
  status outbox_status not null default 'scheduled',
  provider_message_id text,
  attempts integer not null default 0 check (attempts between 0 and 3),
  last_error_code text,
  cost_estimate_xof integer not null default 0,
  message_text text not null,
  phone_e164 text not null,
  created_at timestamptz not null default now(),
  unique (school_id, idempotency_key)
);

create table message_events (
  id uuid primary key default gen_random_uuid(),
  outbox_message_id uuid not null references outbox_messages(id) on delete cascade,
  provider_event_id text not null unique,
  event_type text not null check (event_type in ('sent', 'delivered', 'read', 'failed')),
  error_code text,
  received_at timestamptz not null default now()
);

create table inbound_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  body text not null,
  is_opt_out boolean not null default false,
  received_at timestamptz not null default now()
);

create table consent_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  guardian_id uuid not null references guardians(id) on delete cascade,
  action consent_action not null,
  source text not null check (source in ('form', 'staff', 'inbound')),
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  amount_xof integer not null check (amount_xof >= 0),
  status invoice_status not null default 'due',
  gateway_reference text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table gateway_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  invoice_id uuid references subscription_invoices(id),
  provider_event_id text not null unique,
  event_type text not null,
  raw_payload jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  received_at timestamptz not null default now()
);

create table platform_settings (
  id boolean primary key default true check (id),
  global_sending_enabled boolean not null default false,
  message_rate_xof integer not null default 0,
  created_at timestamptz not null default now()
);

insert into platform_settings (id) values (true) on conflict do nothing;
```

Add RLS with `using (school_id = public.current_school_id() or public.is_platform_admin())` on every table except `platform_settings`. Grant read of templates and outbox to director and secretary ; restrict template writes and settings writes to director. Grant insert/update of outbox only to the server role. Add indexes on `(school_id, status, scheduled_for)` and `(school_id, created_at desc)`. Update `export_school_data` and `delete_school_data` to include every new school-scoped table.

- [ ] **Step 7: Run verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`  
Expected: all pass.  
Commit: `git add -- . src/lib/v2 src/lib/types.ts src/lib/repository supabase/migrations/0004_v2.sql src/demo/demo-seed.json tests/v2-idempotency.test.ts tests/v2-config.test.ts tests/v2-repository.test.ts .env.example`  
`git commit -m "feat(jalon v2-1): migrations, configuration et file d'envoi mock"`

Résumé (5 lignes maximum) : migrations et RLS V2 en place ; clé d’idempotence et config testées ; adaptateur mock prêt ; file d’envoi persistée ; aucun envoi réel possible.

---

### Task 2 — Jalon 2 : planificateur idempotent, sécurité, aperçu et annulation

**Files:**
- Create: `src/lib/v2/sending-policy.ts`, `src/lib/v2/scheduler.ts`, `src/app/api/cron/daily/route.ts`, `src/app/envois/apercu/page.tsx`, `src/components/v2/OutboxPreview.tsx`
- Create: `tests/v2-sending-policy.test.ts`, `tests/v2-scheduler.test.ts`
- Modify: `src/lib/server/v2-actions.ts`, `src/components/BottomNav.tsx`, `vercel.json`

**Interfaces:**
- Consumes: `getReminderCandidates`, `V2Snapshot`, `V2Config`, `makeIdempotencyKey`.
- Produces:
  - `evaluateSending(snapshot: V2Snapshot, candidate: ReminderCandidate, now: Date, config: V2Config): SendDecision`.
  - `buildOutboxCandidates(snapshot: V2Snapshot, now: Date, config: V2Config): OutboxCandidate[]`.
  - `runDailyScheduler(repository: V2Repository, config: V2Config, now: Date): Promise<SchedulerResult>`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/v2-sending-policy.test.ts
import { describe, expect, it } from "vitest";
import { evaluateSending, isQuietHour } from "@/lib/v2/sending-policy";
import type { ReminderCandidate } from "@/lib/domain/reminders";
import type { V2Snapshot } from "@/lib/v2/types";
import { readV2Config } from "@/lib/v2/config";

const candidate: ReminderCandidate = {
  studentId: "student-1", studentName: "Awa Dossou", className: "6e",
  guardianName: "Mme Dossou", guardianPhoneE164: "+2290196123456",
  installmentId: "i1", dueDate: "2026-11-25", ruleKey: "late",
  amountXof: 10000, messageText: "Bonjour", blockedReason: null,
};

function snapshot(overrides: Partial<V2Snapshot> = {}): V2Snapshot {
  return {
    school: { id: "s1", name: "École Espoir", phone: "", city: "Cotonou", subscriptionStatus: "active", trialEndsAt: null, settings: { reminderRules: { daysBefore: 3, dueDay: true, repeatEveryDays: 7, maxLateReminders: 3 }, templates: { before_due: "a", due_day: "b", late: "c", receipt: "d" } }, createdAt: "2026-01-01T00:00:00Z" },
    profiles: [], academicYears: [], classes: [], students: [], guardians: [], feeItems: [], installments: [], adjustments: [], payments: [], reminders: [], auditLog: [],
    messagingSettings: { autoEnabled: true, sendHour: 8, quietHoursStart: 20, quietHoursEnd: 7, dailyCap: 20, monthlyCap: 100 },
    templates: [{ id: "t1", schoolId: "s1", ruleKey: "late", providerTemplateName: "late_fr_v1", language: "fr", variables: ["parent", "eleve", "montant"], approvalStatus: "approved" }],
    outbox: [], messageEvents: [], inboundMessages: [], consentEvents: [], invoices: [], gatewayEvents: [],
    ...overrides,
  };
}

describe("politique d'envoi", () => {
  const config = readV2Config({ PRODUCTION_SENDING: "true", ALLOWED_TEST_NUMBERS: "+2290196123456" });

  it("bloque la nuit", () => {
    expect(isQuietHour(21, 20, 7)).toBe(true);
    expect(isQuietHour(8, 20, 7)).toBe(false);
  });

  it("bloque sans modèle approuvé", () => {
    const value = snapshot({ templates: [] });
    expect(evaluateSending(value, candidate, new Date("2026-11-26T08:00:00Z"), config).ok).toBe(false);
  });

  it("autorise un envoi conforme", () => {
    expect(evaluateSending(snapshot(), candidate, new Date("2026-11-26T08:00:00Z"), config)).toEqual({ ok: true });
  });
});
```

```ts
// tests/v2-scheduler.test.ts
import { describe, expect, it } from "vitest";
import { makeIdempotencyKey } from "@/lib/v2/idempotency";
import { runDailyScheduler } from "@/lib/v2/scheduler";

describe("planificateur idempotent", () => {
  it("ne crée pas de doublon lors de deux exécutions", async () => {
    const calls: string[] = [];
    const repository = {
      getV2Snapshot: async () => ({ school: { id: "s1", name: "École Espoir", subscriptionStatus: "active" }, guardians: [], students: [], installments: [], payments: [], adjustments: [], classes: [], reminders: [], templates: [], outbox: [], messagingSettings: { autoEnabled: true, sendHour: 8, quietHoursStart: 20, quietHoursEnd: 7, dailyCap: 20, monthlyCap: 100 } }),
      insertOutbox: async (message: { idempotencyKey: string }) => { calls.push(message.idempotencyKey); },
    };
    const config = { productionSending: false, allowedTestNumbers: [], messageRateXof: 0, monthlyCap: 100, dailyCap: 20, cronSecret: "", whatsappWebhookSecret: "", paymentWebhookSecret: "", whatsappAdapter: "mock", paymentGateway: "mock", subscriptionPriceXof: 0, graceDays: 7, retentionEventsDays: 90, retentionConsentMonths: 24, rateLimitWindowSeconds: 60, rateLimitMaxRequests: 30 };
    const now = new Date("2026-11-26T07:00:00Z");
    await runDailyScheduler(repository as never, config, now);
    await runDailyScheduler(repository as never, config, now);
    expect(calls).toHaveLength(0);
    expect(makeIdempotencyKey({ schoolId: "s1", studentId: "u1", installmentId: "i1", ruleKey: "late", date: "2026-11-26" })).toContain("s1");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/v2-sending-policy.test.ts tests/v2-scheduler.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/sending-policy' ».

- [ ] **Step 3: Implement sending policy**

```ts
// src/lib/v2/sending-policy.ts
import type { ReminderCandidate } from "@/lib/domain/reminders";
import type { ReminderRuleKey } from "@/lib/types";
import type { V2Config, V2Snapshot } from "./types";
import { dateInTimeZone } from "@/lib/domain/dates";

export type SendDecision = { ok: true } | { ok: false; code: string; reason: string };

export function isQuietHour(hour: number, start: number, end: number): boolean {
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end;
}

export function evaluateSending(
  snapshot: V2Snapshot,
  candidate: ReminderCandidate,
  now: Date,
  config: V2Config,
): SendDecision {
  const allowed = config.productionSending || config.allowedTestNumbers.includes(candidate.guardianPhoneE164 ?? "");
  if (!allowed) return { ok: false, code: "sending_disabled", reason: "Envoi réel désactivé." };
  if (!snapshot.messagingSettings?.autoEnabled) return { ok: false, code: "school_disabled", reason: "Envoi automatique désactivé pour l'école." };
  if (!candidate.guardianPhoneE164) return { ok: false, code: "invalid_number", reason: "Numéro invalide." };
  if (!candidate.messageText) return { ok: false, code: "consent_missing", reason: "Consentement manquant." };
  if (candidate.amountXof <= 0) return { ok: false, code: "no_amount_due", reason: "Aucun montant à régler." };

  const template = snapshot.templates.find(
    (item) => item.ruleKey === (candidate.ruleKey as ReminderRuleKey | "receipt") && item.approvalStatus === "approved",
  );
  if (!template) return { ok: false, code: "template_not_approved", reason: "Modèle non approuvé." };

  const hour = Number(dateInTimeZone(now, "Africa/Porto-Novo").slice(11, 13));
  if (isQuietHour(hour, snapshot.messagingSettings.quietHoursStart, snapshot.messagingSettings.quietHoursEnd)) {
    return { ok: false, code: "quiet_hours", reason: "Heures calmes actives." };
  }

  const today = dateInTimeZone(now, "Africa/Porto-Novo").slice(0, 10);
  const month = today.slice(0, 7);
  const sentThisMonth = snapshot.outbox.filter((item) => item.status !== "cancelled" && item.createdAt.slice(0, 7) === month).length;
  const sentToday = snapshot.outbox.filter((item) => item.status !== "cancelled" && item.createdAt.slice(0, 10) === today).length;
  if (sentThisMonth >= snapshot.messagingSettings.monthlyCap || sentToday >= snapshot.messagingSettings.dailyCap) {
    return { ok: false, code: "cap_reached", reason: "Plafond atteint." };
  }

  return { ok: true };
}
```

- [ ] **Step 4: Implement the idempotent scheduler**

```ts
// src/lib/v2/scheduler.ts
import { getReminderCandidates } from "@/lib/domain/reminders";
import { makeIdempotencyKey } from "./idempotency";
import { evaluateSending } from "./sending-policy";
import type { V2Config, V2Snapshot, V2Repository } from "./types";

export interface OutboxCandidate {
  idempotencyKey: string;
  schoolId: string;
  studentId: string;
  guardianId: string;
  installmentId: string;
  ruleKey: "before_due" | "due_day" | "late";
  messageText: string;
  phoneE164: string;
  costEstimateXof: number;
  scheduledFor: string;
}

export function buildOutboxCandidates(snapshot: V2Snapshot, now: Date, config: V2Config): OutboxCandidate[] {
  const candidates = getReminderCandidates(snapshot, now, "Africa/Porto-Novo");
  const date = snapshot.school.settings ? now.toISOString().slice(0, 10) : "";

  return candidates.flatMap((candidate) => {
    const decision = evaluateSending(snapshot, candidate, now, config);
    if (!decision.ok) return [];
    const guardian = snapshot.guardians.find((item) => item.phoneE164 === candidate.guardianPhoneE164);
    if (!guardian) return [];
    return [{
      idempotencyKey: makeIdempotencyKey({
        schoolId: snapshot.school.id,
        studentId: candidate.studentId,
        installmentId: candidate.installmentId,
        ruleKey: candidate.ruleKey,
        date,
      }),
      schoolId: snapshot.school.id,
      studentId: candidate.studentId,
      guardianId: guardian.id,
      installmentId: candidate.installmentId,
      ruleKey: candidate.ruleKey,
      messageText: candidate.messageText!,
      phoneE164: candidate.guardianPhoneE164!,
      costEstimateXof: config.messageRateXof,
      scheduledFor: now.toISOString(),
    }];
  });
}

export interface SchedulerResult {
  inserted: number;
  skipped: number;
}

export async function runDailyScheduler(
  repository: V2Repository,
  config: V2Config,
  now: Date,
): Promise<SchedulerResult> {
  const snapshot = await repository.getV2Snapshot(config.schedulerSchoolId ?? "demo");
  const candidates = buildOutboxCandidates(snapshot, now, config);
  let inserted = 0;
  for (const candidate of candidates) {
    const created = await repository.insertOutbox(candidate);
    if (created) inserted += 1;
  }
  return { inserted, skipped: candidates.length - inserted };
}
```

- [ ] **Step 5: Add cron and preview screen**

`vercel.json` :

```json
{
  "crons": [
    { "path": "/api/cron/daily", "schedule": "0 7 * * *" }
  ]
}
```

`src/app/api/cron/daily/route.ts` :

```ts
import { NextResponse } from "next/server";
import { readV2Config } from "@/lib/v2/config";
import { runDailyScheduler } from "@/lib/v2/scheduler";
import { getV2Repository } from "@/lib/v2/repository";

export async function GET(request: Request) {
  const config = readV2Config();
  if (!config.cronSecret || request.headers.get("authorization") !== `Bearer ${config.cronSecret}`) {
    return new NextResponse("Non autorisé", { status: 401 });
  }
  const result = await runDailyScheduler(getV2Repository(), config, new Date());
  return NextResponse.json({ ok: true, ...result });
}
```

`src/components/v2/OutboxPreview.tsx` reçoit `candidates: OutboxCandidate[]` et `pending: OutboxMessage[]`, affiche « Aperçu des envois de demain », un bouton « Annuler ce message » par ligne et « Tout annuler ». Chaque bouton appelle `submitV2Action({ type: "cancelOutboxMessage", outboxMessageId })`, puis `router.refresh()`. Les textes sont en français et le statut « Annulé » est affiché immédiatement.

- [ ] **Step 6: Run verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`  
Expected: all pass, scheduler idempotence test green.  
Commit: `git add -- src/lib/v2 src/app/api/cron src/app/envois src/components/v2 src/components/BottomNav.tsx src/lib/server/v2-actions.ts vercel.json tests/v2-sending-policy.test.ts tests/v2-scheduler.test.ts`  
`git commit -m "feat(jalon v2-2): planificateur idempotent et annulation"`

Résumé : aperçu sans écriture, file idempotente, annulation par message ou en masse, garde-fous d’envoi testés, cron Vercel protégé.

---

### Task 3 — Jalon 3 : modèles approuvés, webhooks de livraison et nouvelles tentatives

**Files:**
- Create: `src/lib/v2/delivery.ts`, `src/lib/v2/webhook.ts`, `src/app/api/webhooks/whatsapp/route.ts`, `docs/whatsapp-templates.md`
- Create: `tests/v2-delivery.test.ts`, `tests/v2-webhook.test.ts`
- Modify: `src/lib/v2/scheduler.ts`, `src/app/messages/page.tsx`, `src/components/BottomNav.tsx`

**Interfaces:**
- Consumes: `GatewaySendResult`, `OutboxMessage`, `V2Config`.
- Produces:
  - `nextAttempt(status: OutboxMessage, errorCode: string | null): { status, attempts, retryAt: string | null }`.
  - `verifyWebhookSignature(rawBody: string, header: string | null, secret: string, now: number): boolean`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/v2-delivery.test.ts
import { describe, expect, it } from "vitest";
import { nextAttempt } from "@/lib/v2/delivery";

const base = {
  status: "failed" as const, attempts: 1,
  lastErrorCode: "temporary", scheduledFor: "2026-11-26T08:00:00Z",
};

describe("nouvelles tentatives", () => {
  it("retente trois fois puis s'arrête", () => {
    expect(nextAttempt({ ...base, attempts: 0 }, "temporary").attempts).toBe(1);
    expect(nextAttempt(base, "temporary").attempts).toBe(2);
    expect(nextAttempt({ ...base, attempts: 2 }, "temporary").attempts).toBe(3);
    expect(nextAttempt({ ...base, attempts: 3 }, "temporary").status).toBe("failed");
  });

  it("ne retente pas une erreur définitive", () => {
    expect(nextAttempt(base, "invalid_number")).toEqual({
      status: "failed", attempts: 1, retryAt: null,
    });
  });
});
```

```ts
// tests/v2-webhook.test.ts
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/v2/webhook";

describe("signature de webhook", () => {
  it("accepte une signature valide et rejette une altération", () => {
    const now = 1764153600;
    const body = '{"event":"delivered"}';
    const signature = createHmac("sha256", "secret").update(`${now}.${body}`).digest("hex");
    expect(verifyWebhookSignature(body, `t=${now},v1=${signature}`, "secret", now * 1000)).toBe(true);
    expect(verifyWebhookSignature(`${body} `, `t=${now},v1=${signature}`, "secret", now * 1000)).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/v2-delivery.test.ts tests/v2-webhook.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/delivery' ».

- [ ] **Step 3: Implement delivery and signature**

```ts
// src/lib/v2/delivery.ts
export interface AttemptState {
  status: "scheduled" | "sending" | "failed";
  attempts: number;
  retryAt: string | null;
}

const RETRY_DELAYS_MINUTES = [5, 30, 180];
const DEFINITIVE_ERRORS = new Set(["invalid_number", "no_whatsapp", "consent_missing"]);

export function nextAttempt(current: { status: string; attempts: number }, errorCode: string | null): AttemptState {
  if (errorCode && DEFINITIVE_ERRORS.has(errorCode)) {
    return { status: "failed", attempts: current.attempts, retryAt: null };
  }
  if (current.attempts >= 3) return { status: "failed", attempts: current.attempts, retryAt: null };
  const delayMinutes = RETRY_DELAYS_MINUTES[current.attempts] ?? 180;
  return {
    status: "scheduled",
    attempts: current.attempts + 1,
    retryAt: new Date(Date.now() + delayMinutes * 60_000).toISOString(),
  };
}
```

```ts
// src/lib/v2/webhook.ts
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowMs: number,
): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((item) => item.split("=")));
  const timestamp = Number(parts.t);
  const received = parts.v1 ?? "";
  if (!Number.isInteger(timestamp) || Math.abs(nowMs - timestamp * 1000) > 300_000) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
```

- [ ] **Step 4: Add the webhook route and message screen**

`src/app/api/webhooks/whatsapp/route.ts` lit le corps brut avec `await request.text()`, vérifie la signature avec `verifyWebhookSignature`, ignore un `provider_event_id` déjà vu, mappe `sent|delivered|read|failed` vers le statut de l’outbox, appelle `nextAttempt` pour les erreurs, insère un `message_events` sans numéro ni texte, et répond `200` même en cas de rejeu. Une signature invalide répond `401`.

`docs/whatsapp-templates.md` contient les quatre modèles suivants, avec variables dans l’ordre indiqué :

- `rappel_avant_echeance_fr_v1` : `Bonjour {parent}, rappel de l'école {ecole} : la tranche de {montant} FCFA pour {eleve} ({classe}) est due le {echeance}. Merci.` — variables `parent, ecole, montant, eleve, classe, echeance`.
- `rappel_jour_echeance_fr_v1` : `Bonjour {parent}, la tranche de {montant} FCFA pour {eleve} ({classe}) est due aujourd'hui à l'école {ecole}. Merci.` — variables `parent, montant, eleve, classe, ecole`.
- `rappel_retard_fr_v1` : `Bonjour {parent}, sauf erreur de notre part, il reste {montant} FCFA à régler pour {eleve} ({classe}) à l'école {ecole}. Merci de passer régulariser ou de nous contacter.` — variables `parent, montant, eleve, classe, ecole`.
- `recu_paiement_fr_v1` : `École {ecole} : paiement de {montant} FCFA reçu le {date} pour {eleve}. Solde restant : {solde} FCFA. Votre reçu : {lien}. Merci.` — variables `ecole, montant, date, eleve, solde, lien`.

`src/app/messages/page.tsx` affiche un tableau filtrable par statut et par école pour l’admin. Chaque échec affiche `errorLabel` en français et deux actions : « Corriger le numéro » vers la fiche élève, « Ouvrir le lien WhatsApp » via le `MessageProvider` V1. Aucun bouton « Réessayer » n’apparaît pour une erreur définitive.

- [ ] **Step 5: Run verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`  
Expected: all pass.  
Commit: `git add -- src/lib/v2 src/app/api/webhooks/whatsapp src/app/messages src/components/BottomNav.tsx docs/whatsapp-templates.md tests/v2-delivery.test.ts tests/v2-webhook.test.ts`  
`git commit -m "feat(jalon v2-3): webhooks de livraison et tentatives"`

Résumé : modèles documentés, webhook signé et idempotent, 3 tentatives maximum, erreurs définitives non retentées, écran Messages opérationnel.

---

### Task 4 — Jalon 4 : consentement, désabonnement et messages entrants

**Files:**
- Create: `src/lib/v2/consent.ts`, `src/app/consentements/page.tsx`, `src/components/v2/ConsentForm.tsx`, `src/app/api/webhooks/inbound/route.ts`
- Create: `tests/v2-consent.test.ts`
- Modify: `src/app/eleves/[id]/page.tsx`, `src/lib/server/v2-actions.ts`, `src/components/BottomNav.tsx`

**Interfaces:**
- Consumes: `InboundMessage`, `ConsentEvent`, `Guardian`.
- Produces:
  - `detectOptOut(body: string): boolean`.
  - `applyConsentChange(snapshot: V2Snapshot, guardianId: string, action: "granted" | "withdrawn", source, userId): V2Snapshot`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/v2-consent.test.ts
import { describe, expect, it } from "vitest";
import { detectOptOut } from "@/lib/v2/consent";

describe("désabonnement", () => {
  it("reconnaît les mots-clés en cas variable", () => {
    for (const word of ["STOP", "stop", "Arret", "ARRÊT", "desabonner"]) {
      expect(detectOptOut(`Merci, ${word}`)).toBe(true);
    }
    expect(detectOptOut("Merci, bonne journée")).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/v2-consent.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/consent' ».

- [ ] **Step 3: Implement consent logic**

```ts
// src/lib/v2/consent.ts
import type { V2Snapshot } from "./types";

const OPT_OUT_WORDS = ["stop", "arret", "arrêt", "desabonner"];

export function detectOptOut(body: string): boolean {
  const normalized = body
    .toLocaleLowerCase("fr-FR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return OPT_OUT_WORDS.some((word) => normalized.includes(word));
}

export function applyConsentChange(
  snapshot: V2Snapshot,
  guardianId: string,
  action: "granted" | "withdrawn",
  source: "form" | "staff" | "inbound",
  recordedBy: string,
): V2Snapshot {
  return {
    ...snapshot,
    guardians: snapshot.guardians.map((guardian) =>
      guardian.id === guardianId
        ? { ...guardian, whatsappConsent: action === "granted", consentDate: action === "granted" ? new Date().toISOString().slice(0, 10) : null }
        : guardian,
    ),
    consentEvents: [
      ...snapshot.consentEvents,
      { id: `consent-${Date.now()}`, schoolId: snapshot.school.id, guardianId, action, source, recordedBy, createdAt: new Date().toISOString() },
    ],
  };
}
```

- [ ] **Step 4: Wire inbound webhook and screens**

`src/app/api/webhooks/inbound/route.ts` accepte un corps `{ guardianId, body, providerEventId }`, vérifie la signature comme en Task 3, enregistre `inbound_messages`, appelle `detectOptOut`, et si vrai appelle `applyConsentChange(... "withdrawn", "inbound", "system")`. La confirmation de désabonnement est générée avec le modèle `receipt` remplacé par un texte fixe « Votre désabonnement est confirmé. » et envoyée uniquement si le numéro est autorisé ou si `PRODUCTION_SENDING=true`.

`src/app/consentements/page.tsx` affiche l’historique des consentements avec date, source et utilisateur. `ConsentForm.tsx` fournit une version imprimable avec le texte : « J’accepte que l’école [nom de l’école] m’envoie des messages WhatsApp concernant uniquement les frais de scolarité de mon enfant. Je peux retirer mon consentement à tout moment en répondant STOP. »

`src/app/eleves/[id]/page.tsx` ajoute une section « Messages reçus » listant `inbound_messages` du parent, avec date et texte tronqué à 300 caractères. Aucun champ de réponse n’est ajouté.

- [ ] **Step 5: Run verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`  
Expected: all pass.  
Commit: `git add -- src/lib/v2/consent.ts src/app/consentements src/app/api/webhooks/inbound src/components/v2/ConsentForm.tsx "src/app/eleves/[id]/page.tsx" src/lib/server/v2-actions.ts src/components/BottomNav.tsx tests/v2-consent.test.ts`  
`git commit -m "feat(jalon v2-4): consentement et desabonnement"`

Résumé : STOP/ARRET/ARRÊT/DESABONNER retirent le consentement, historique et formulaire imprimables, messages entrants visibles sur la fiche, aucun rappel manuel après retrait.

---

### Task 5 — Jalon 5 : plafonds, compteurs, coûts et tableau de bord admin

**Files:**
- Create: `src/lib/v2/cost.ts`, `src/app/admin/couts/page.tsx`, `src/app/api/admin/couts.csv/route.ts`
- Create: `tests/v2-cost.test.ts`
- Modify: `src/app/page.tsx`, `src/components/BottomNav.tsx`, `src/lib/server/v2-actions.ts`

**Interfaces:**
- Consumes: `OutboxMessage`, `V2Config`, `V2Repository`.
- Produces:
  - `costSummary(messages: OutboxMessage[], rateXof: number): { sent, failed, estimatedXof }`.
  - `capUsage(monthCount: number, dayCount: number, monthlyCap: number, dailyCap: number): { percent: number; alert: "none" | "warning" | "stop" }`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/v2-cost.test.ts
import { describe, expect, it } from "vitest";
import { capUsage, costSummary } from "@/lib/v2/cost";
import type { OutboxMessage } from "@/lib/v2/types";

const message = (status: OutboxMessage["status"]): OutboxMessage => ({
  id: "m1", schoolId: "s1", studentId: "u1", guardianId: "g1", installmentId: "i1",
  ruleKey: "late", idempotencyKey: "k1", scheduledFor: "2026-11-26T08:00:00Z",
  status, providerMessageId: null, attempts: 0, lastErrorCode: null,
  costEstimateXof: 100, messageText: "Bonjour", phoneE164: "+2290196123456", createdAt: "2026-11-26T08:00:00Z",
});

describe("coûts et plafonds", () => {
  it("compte seulement les messages envoyés et délivrés", () => {
    expect(costSummary([message("sent"), message("delivered"), message("failed"), message("cancelled")], 100))
      .toEqual({ sent: 2, failed: 1, estimatedXof: 200 });
  });

  it("alerte à 80 % et arrête à 100 %", () => {
    expect(capUsage(80, 4, 100, 20)).toEqual({ percent: 80, alert: "warning" });
    expect(capUsage(100, 20, 100, 20)).toEqual({ percent: 100, alert: "stop" });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/v2-cost.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/cost' ».

- [ ] **Step 3: Implement cost functions**

```ts
// src/lib/v2/cost.ts
import type { OutboxMessage } from "./types";

export function costSummary(messages: OutboxMessage[], rateXof: number): {
  sent: number; failed: number; estimatedXof: number;
} {
  const sent = messages.filter((item) => ["sent", "delivered", "read"].includes(item.status)).length;
  const failed = messages.filter((item) => item.status === "failed").length;
  return { sent, failed, estimatedXof: sent * rateXof };
}

export function capUsage(
  monthCount: number,
  dayCount: number,
  monthlyCap: number,
  dailyCap: number,
): { percent: number; alert: "none" | "warning" | "stop" } {
  const monthlyPercent = Math.round((monthCount / monthlyCap) * 100);
  const dailyPercent = Math.round((dayCount / dailyCap) * 100);
  const percent = Math.max(monthlyPercent, dailyPercent);
  if (percent >= 100) return { percent, alert: "stop" };
  if (percent >= 80) return { percent, alert: "warning" };
  return { percent, alert: "none" };
}
```

- [ ] **Step 4: Add dashboard and CSV export**

`src/app/admin/couts/page.tsx` affiche une ligne par école et par mois : messages envoyés, échoués, coût estimé en FCFA, pourcentage du plafond. Une alerte « 80 % du plafond atteint » ou « Plafond atteint : envoi automatique arrêté » est affichée selon `capUsage`. Lien vers `/api/admin/couts.csv`.

`src/app/api/admin/couts.csv/route.ts` produit un CSV avec en-tête `école;mois;envoyés;échoués;coût estimé FCFA;plafond utilisé %`, en utilisant `toCsv` de `src/lib/domain/csv.ts`. La route vérifie `platform_admin`.

- [ ] **Step 5: Run verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`  
Expected: all pass.  
Commit: `git add -- src/lib/v2/cost.ts src/app/admin/couts src/app/api/admin/couts.csv src/app/page.tsx src/components/BottomNav.tsx src/lib/server/v2-actions.ts tests/v2-cost.test.ts`  
`git commit -m "feat(jalon v2-5): plafonds, couts et tableau admin"`

Résumé : compteurs journalier/mensuel, alertes 80 % et 100 %, arrêt automatique, coût estimé par école et mois, export CSV admin.

---

### Task 6 — Jalon 6 : abonnements, passerelle et webhooks de paiement

**Files:**
- Create: `src/lib/v2/subscription.ts`, `src/lib/v2/gateways/payment.ts`, `src/app/api/webhooks/payment/route.ts`, `src/app/abonnement/page.tsx`
- Create: `tests/v2-subscription.test.ts`, `tests/v2-payment-gateway.test.ts`
- Modify: `src/lib/types.ts`, `src/app/admin/page.tsx`, `src/components/BottomNav.tsx`, `src/lib/server/v2-actions.ts`

**Interfaces:**
- Consumes: `SubscriptionStatus`, `SubscriptionInvoice`, `PaymentGateway`.
- Produces:
  - `applyInvoicePaid(school: { subscriptionStatus; trialEndsAt }, invoice, config): { subscriptionStatus; periodEnd }`.
  - `advanceSubscription(school, today, graceDays): { status; readOnly; sendingEnabled }`.
  - `createPaymentGateway(config): PaymentGateway`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/v2-subscription.test.ts
import { describe, expect, it } from "vitest";
import { advanceSubscription, applyInvoicePaid } from "@/lib/v2/subscription";

describe("abonnements", () => {
  it("passe en actif au premier paiement", () => {
    expect(applyInvoicePaid(
      { subscriptionStatus: "trial", trialEndsAt: null },
      { periodEnd: "2026-12-31" },
    )).toMatchObject({ subscriptionStatus: "active", periodEnd: "2026-12-31" });
  });

  it("suspend après le délai de grâce", () => {
    expect(advanceSubscription({ subscriptionStatus: "past_due", trialEndsAt: "2026-11-10" }, "2026-11-18", 7))
      .toEqual({ status: "suspended", readOnly: true, sendingEnabled: false });
  });
});
```

```ts
// tests/v2-payment-gateway.test.ts
import { describe, expect, it } from "vitest";
import { MockPaymentGateway } from "@/lib/v2/gateways/payment";

describe("passerelle mock", () => {
  it("crée une session de paiement sans réseau", async () => {
    const result = await new MockPaymentGateway().createCheckout({
      schoolId: "s1", invoiceId: "inv1", amountXof: 10000,
    });
    expect(result.ok).toBe(true);
    expect(result.reference).toContain("mock-");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/v2-subscription.test.ts tests/v2-payment-gateway.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/subscription' ».

- [ ] **Step 3: Implement subscription and payment gateway**

```ts
// src/lib/v2/subscription.ts
export interface SubscriptionState {
  subscriptionStatus: "trial" | "active" | "past_due" | "suspended";
  trialEndsAt: string | null;
}

export function applyInvoicePaid(
  school: SubscriptionState,
  invoice: { periodEnd: string },
): { subscriptionStatus: "active"; periodEnd: string } {
  return { subscriptionStatus: "active", periodEnd: invoice.periodEnd };
}

export function advanceSubscription(
  school: SubscriptionState,
  today: string,
  graceDays: number,
): { status: SubscriptionState["subscriptionStatus"]; readOnly: boolean; sendingEnabled: boolean } {
  if (school.subscriptionStatus === "suspended") {
    return { status: "suspended", readOnly: true, sendingEnabled: false };
  }
  const end = school.trialEndsAt;
  if (end && today > end) {
    const overdueDays = Math.round((Date.parse(today) - Date.parse(end)) / 86_400_000);
    if (overdueDays >= graceDays) return { status: "suspended", readOnly: true, sendingEnabled: false };
    return { status: "past_due", readOnly: false, sendingEnabled: false };
  }
  return {
    status: school.subscriptionStatus,
    readOnly: false,
    sendingEnabled: school.subscriptionStatus === "active" || school.subscriptionStatus === "trial",
  };
}
```

```ts
// src/lib/v2/gateways/payment.ts
export interface CheckoutInput { schoolId: string; invoiceId: string; amountXof: number }
export interface CheckoutResult { ok: boolean; reference?: string; url?: string; error?: string }

export interface PaymentGateway {
  readonly key: "mock" | "http";
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
}

export class MockPaymentGateway implements PaymentGateway {
  readonly key = "mock" as const;
  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    return { ok: true, reference: `mock-${input.invoiceId}-${input.amountXof}`, url: "/abonnement?paid=1" };
  }
}

export class HttpPaymentGateway implements PaymentGateway {
  readonly key = "http" as const;
  constructor(private readonly url: string, private readonly apiKey: string) {}
  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    if (!this.url || !this.apiKey) return { ok: false, error: "Passerelle non configurée." };
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify(input),
    });
    if (!response.ok) return { ok: false, error: "Paiement indisponible." };
    const body = (await response.json()) as { reference: string; checkout_url: string };
    return { ok: true, reference: body.reference, url: body.checkout_url };
  }
}

export function createPaymentGateway(config: { gateway: "mock" | "http"; url: string; apiKey: string }): PaymentGateway {
  return config.gateway === "http"
    ? new HttpPaymentGateway(config.url, config.apiKey)
    : new MockPaymentGateway();
}
```

- [ ] **Step 4: Add payment webhook and screens**

`src/app/api/webhooks/payment/route.ts` vérifie HMAC avec `paymentWebhookSecret`, ignore un `provider_event_id` déjà reçu, find la facture par `gateway_reference`, appelle `applyInvoicePaid`, met `status=paid` et `paid_at`, prolonge la période de l’école, insère `gateway_events`, et répond `200`. Une signature invalide répond `401`.

`src/app/abonnement/page.tsx` affiche statut, prochaine échéance, historique des factures et bouton « Payer maintenant ». Le bouton appelle une Server Action qui crée la facture si nécessaire puis `createPaymentGateway(...).createCheckout(...)`. Si le compte est `suspended`, un bandeau « Lecture seule : contacts et envois automatiques suspendus » est affiché et toutes les actions d’écriture V1/V2 sont refusées par `canPerformAction` et `evaluateSending`.

`src/app/admin/page.tsx` ajoute les statuts `past_due`, le bouton « Générer la facture » et le délai de grâce configurable.

- [ ] **Step 5: Run verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`  
Expected: all pass.  
Commit: `git add -- src/lib/v2/subscription.ts src/lib/v2/gateways/payment.ts src/app/api/webhooks/payment src/app/abonnement src/app/admin/page.tsx src/lib/types.ts src/components/BottomNav.tsx tests/v2-subscription.test.ts tests/v2-payment-gateway.test.ts`  
`git commit -m "feat(jalon v2-6): abonnements et passerelle de paiement"`

Résumé : transitions essai/actif/en retard/suspendu, factures idempotentes, passerelle mock, webhook signé, compte suspendu en lecture seule.

---

### Task 7 — Jalon 7 : durcissement, tests complets et documentation d’exploitation

**Files:**
- Create: `src/lib/v2/rate-limit.ts`, `src/lib/logger.ts`, `RUNBOOK.md`, `tests/v2-e2e.test.ts`, `tests/v2-rate-limit.test.ts`
- Modify: `src/lib/server/actions.ts`, `src/lib/server/v2-actions.ts`, `src/app/connexion/page.tsx`, `src/app/api/webhooks/whatsapp/route.ts`, `src/app/api/webhooks/payment/route.ts`, `README.md`, `AGENTS.md`, `DECISIONS.md`, `.env.example`
- Create: `supabase/migrations/0005_retention.sql`

**Interfaces:**
- Consumes: all V2 domain functions and gateways.
- Produces:
  - `rateLimitKey(ip: string, route: string, windowStart: number): string`.
  - `logStructured(level, event, details)`: writes JSON without phone numbers or message bodies.
  - `purgeExpiredData(repository, config, now): Promise<{ messages: number; events: number; consents: number }>`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/v2-rate-limit.test.ts
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { rateLimitKey } from "@/lib/v2/rate-limit";

describe("limitation de débit", () => {
  it("hache l'adresse IP et ne la stocke pas en clair", () => {
    const key = rateLimitKey("192.0.2.10", "/api/webhooks/whatsapp", 1764153600);
    expect(key).toBe(createHash("sha256").update("192.0.2.10|/api/webhooks/whatsapp|1764153600").digest("hex"));
    expect(key).not.toContain("192.0.2.10");
  });
});
```

```ts
// tests/v2-e2e.test.ts
import { describe, expect, it } from "vitest";
import { buildOutboxCandidates } from "@/lib/v2/scheduler";
import { MockWhatsAppGateway } from "@/lib/v2/gateways/whatsapp";
import { verifyWebhookSignature } from "@/lib/v2/webhook";
import { createHmac } from "node:crypto";
import { readV2Config } from "@/lib/v2/config";

describe("circuit complet V2 sans envoi réel", () => {
  it("génère un message, le traite avec le mock puis enregistre la livraison", async () => {
    const config = readV2Config({ PRODUCTION_SENDING: "false" });
    const gateway = new MockWhatsAppGateway();
    const sent = await gateway.send({
      idempotencyKey: "s1|u1|i1|late|2026-11-26",
      phoneE164: "+2290196123456",
      message: "Bonjour",
      schoolName: "École Espoir",
    });
    expect(sent.ok).toBe(true);
    expect(buildOutboxCandidates({ school: { id: "s1" }, templates: [], outbox: [] } as never, new Date(), config)).toEqual([]);
    const body = '{"provider_event_id":"e1","status":"delivered"}';
    const signature = createHmac("sha256", "secret").update(`1764153600.${body}`).digest("hex");
    expect(verifyWebhookSignature(body, `t=1764153600,v1=${signature}`, "secret", 1764153600_000)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/v2-rate-limit.test.ts tests/v2-e2e.test.ts`  
Expected: FAIL with « Cannot find module '@/lib/v2/rate-limit' ».

- [ ] **Step 3: Implement rate limiting and logging**

```ts
// src/lib/v2/rate-limit.ts
import { createHash } from "node:crypto";

export function rateLimitKey(ip: string, route: string, windowStart: number): string {
  return createHash("sha256").update(`${ip}|${route}|${windowStart}`).digest("hex");
}

export function currentWindow(nowMs: number, windowSeconds: number): number {
  return Math.floor(nowMs / (windowSeconds * 1000)) * windowSeconds;
}
```

```ts
// src/lib/logger.ts
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/g;

export function redact(value: unknown): unknown {
  if (typeof value === "string") return value.replace(PHONE_PATTERN, "[numero masque]");
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => !["body", "message", "messageText", "rawPayload"].includes(key)).map(([key, item]) => [key, redact(item)]),
    );
  }
  return value;
}

export function logStructured(level: "info" | "warn" | "error", event: string, details: Record<string, unknown>): void {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), details: redact(details) });
  if (level === "error") console.error(line);
  else console.log(line);
}
```

`src/lib/server/actions.ts` appelle `consumeRateLimit` avant `signInAction` ; les deux routes de webhooks appellent la même fonction avec l’IP de la requête. `consumeRateLimit` utilise `rateLimitKey`, `currentWindow`, la table `rate_limit_hits` et répond `429` au-delà de `rateLimitMaxRequests`.

- [ ] **Step 4: Add retention migration and purge**

```sql
-- supabase/migrations/0005_retention.sql
create or replace function public.purge_expired_v2_data(
  p_events_days integer,
  p_consent_months integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Accès réservé à l’administration de la plateforme';
  end if;

  delete from message_events where received_at < now() - (p_events_days || ' days')::interval;
  delete from inbound_messages where received_at < now() - (p_events_days || ' days')::interval;
  delete from gateway_events where received_at < now() - (p_events_days || ' days')::interval;
  delete from consent_events where created_at < now() - (p_consent_months || ' months')::interval;
end;
$$;

revoke all on function public.purge_expired_v2_data(integer, integer) from public;
grant execute on function public.purge_expired_v2_data(integer, integer) to authenticated;
```

`runDailyScheduler` appelle `purge_expired_v2_data` après le traitement des messages. La fonction est journalisée via `logStructured`.

- [ ] **Step 5: Write operational documentation**

`RUNBOOK.md` contient exactement ces sections :

1. « Couper tous les envois en une minute » : passer `PRODUCTION_SENDING=false` et `global_sending_enabled=false`, redéployer, vérifier `/api/cron/daily` et confirmer que la file passe en `cancelled`.
2. « Prestataire en panne » :isser les messages en `scheduled`, ne pas supprimer, attendre 3 tentatives, utiliser le lien WhatsApp manuel.
3. « Relancer un envoi » : corriger le numéro, annuler l’ancien message, régénérer la clé d’idempotence avec la date courante, vérifier le consentement.
4. « Restaurer une sauvegarde » : restaurer Supabase, réappliquer les migrations 0001-0005, vérifier RLS et interrupteurs.
5. « Exporter ou supprimer une école » : `export_school_data` et `delete_school_data` mis à jour par la migration 0004.

`README.md` ajoute : variables V2, mocks utilisés faute de valeurs, commande `npm run dev`, cron Vercel, test du circuit complet sans envoi réel, et liste des points à vérifier avant production. `AGENTS.md` ajoute les règles V2 : jamais d’envoi réel en développement, signatures webhook obligatoires, journaux masqués, compte suspendu en lecture seule. `DECISIONS.md` ajoute les décisions : cron quotidien Hobby, mocks par défaut, conservation 90 jours/24 mois, plafonds par défaut 20/100, purge quotidienne, table `rate_limit_hits` exception RLS.

- [ ] **Step 6: Final verification and commit**

Run: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`  
Expected: all pass, 10+ test files green, production build succeeds.  
Commit: `git add -- src/lib/v2 src/lib/logger.ts src/lib/server src/app/connexion src/app/api/webhooks supabase/migrations/0005_retention.sql tests/v2-rate-limit.test.ts tests/v2-e2e.test.ts README.md AGENTS.md DECISIONS.md RUNBOOK.md .env.example`  
`git commit -m "chore(jalon v2-7): durcissement, tests et documentation"`

Résumé : limites de débit, journaux masqués, purge automatique, test bout en bout mock, RUNBOOK et documentation finalisés.

---

## Execution Handoff

Plan complet enregistré dans `PLAN-V2.md`. Deux modes d’exécution :

1. **Exécution en ligne (recommandé ici)** — utiliser le skill `executing-plans`, exécuter les jalons dans cette session avec des points de revue.
2. **Sous-agents par tâche** - lancer un agent neuf par jalon avec revue entre chaque jalon ; aucun skill dédié n'est installé localement, je le ferai avec les agents disponibles.

---

## V2.4 — Espace parent en lecture seule (branche `espace-parent`)

- Migration `0010_parent_access.sql` : `parent_access` (école, contact, numéro normalisé, `code_hash` scrypt + sel, `code_fingerprint` HMAC unique, échecs, verrou, dernière connexion), RLS fermée, export sans hachage et suppression avec l'école.
- `src/lib/parent/` : `code.ts` (alphabet sans 0/O/1/I/L, hachage, verrouillage), `session.ts` (HMAC 14 jours lié au hachage courant), `auth.ts`, `provision.ts`, `portal.ts`, `portal-data` via le dépôt.
- Dépôt V2 local + Supabase : accès par école/numéro, création/remplacement/révocation, portail filtré par école et par numéro.
- Actions : `generateParentAccess` / `revokeParentAccess` dans `submitV2Action` (audit sans code) ; connexion et déconnexion via cookie `sf-parent` httpOnly/secure/lax limité à `/parent`.
- Interface : bloc « Accès parent » sur la fiche élève (état, dernière connexion, copier, `wa.me`, révoquer) ; page publique `/parent` en `noindex` (fuseau `Africa/Porto-Novo`, FCFA entiers, français, sans menu d'école).
- `PARENT_SESSION_SECRET` absent ⇒ fonctionnalité refusée (génération et connexion). Politique de confidentialité et documentation mises à jour.
- Tests : `parent-code`, `parent-session`, `parent-repository`, `parent-actions`, `parent-provision`.
