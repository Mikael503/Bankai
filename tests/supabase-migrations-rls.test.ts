import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Rejoue toutes les migrations Supabase sur une base PostgreSQL vierge (PGlite)
 * puis vérifie l'isolation RLS avec les deux rôles applicatifs (directeur et
 * secrétariat) et l'isolation entre écoles.
 *
 * PGlite ne fournit pas l'extension pgcrypto : Supabase l'installe sur le projet
 * et gen_random_uuid() est natif depuis PostgreSQL 13. Les objets propres à
 * Supabase (rôles, schéma auth, auth.users, auth.uid()) sont simulés ci-dessous.
 */

const MIGRATIONS_DIR = "supabase/migrations";

const ID = {
  directorA: "11111111-1111-4111-8111-111111111111",
  secretaryA: "22222222-2222-4222-8222-222222222222",
  directorB: "33333333-3333-4333-8333-333333333333",
  secretaryB: "44444444-4444-4444-8444-444444444444",
  admin: "55555555-5555-4555-8555-555555555555",
  schoolA: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  schoolB: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  yearA: "aaaaaaaa-0001-4000-8000-000000000001",
  yearB: "bbbbbbbb-0001-4000-8000-000000000001",
  classA: "aaaaaaaa-0002-4000-8000-000000000002",
  classB: "bbbbbbbb-0002-4000-8000-000000000002",
  studentA: "aaaaaaaa-0003-4000-8000-000000000003",
  studentB: "bbbbbbbb-0003-4000-8000-000000000003",
  guardianA: "aaaaaaaa-0004-4000-8000-000000000004",
  guardianB: "bbbbbbbb-0004-4000-8000-000000000004",
  installmentA: "aaaaaaaa-0005-4000-8000-000000000005",
  installmentB: "bbbbbbbb-0005-4000-8000-000000000005",
  paymentA: "aaaaaaaa-0006-4000-8000-000000000006",
  paymentB: "bbbbbbbb-0006-4000-8000-000000000006",
  receiptA: "aaaaaaaa-0007-4000-8000-000000000007",
  parentAccessA: "aaaaaaaa-0008-4000-8000-000000000008",
  emailLogA: "aaaaaaaa-0009-4000-8000-000000000009",
  newStudent: "aaaaaaaa-0010-4000-8000-000000000010",
  newGuardian: "aaaaaaaa-0011-4000-8000-000000000011",
  newInstallment: "aaaaaaaa-0012-4000-8000-000000000012",
  newPayment: "aaaaaaaa-0013-4000-8000-000000000013",
  newYear: "aaaaaaaa-0014-4000-8000-000000000014",
  directorC: "66666666-6666-4666-8666-666666666666",
  schoolC: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  yearC: "cccccccc-0001-4000-8000-000000000001",
  classC: "cccccccc-0002-4000-8000-000000000002",
  studentC: "cccccccc-0003-4000-8000-000000000003",
  guardianC: "cccccccc-0004-4000-8000-000000000004",
  feeC: "cccccccc-0005-4000-8000-000000000005",
  installmentC: "cccccccc-0006-4000-8000-000000000006",
  adjustmentC: "cccccccc-0007-4000-8000-000000000007",
  paymentC: "cccccccc-0008-4000-8000-000000000008",
  reminderC: "cccccccc-0009-4000-8000-000000000009",
  auditC: "cccccccc-0010-4000-8000-000000000010",
  templateC: "cccccccc-0011-4000-8000-000000000011",
  outboxC: "cccccccc-0012-4000-8000-000000000012",
  eventC: "cccccccc-0013-4000-8000-000000000013",
  inboundC: "cccccccc-0014-4000-8000-000000000014",
  consentC: "cccccccc-0015-4000-8000-000000000015",
  invoiceC: "cccccccc-0016-4000-8000-000000000016",
  gatewayC: "cccccccc-0017-4000-8000-000000000017",
  subscriptionC: "cccccccc-0018-4000-8000-000000000018",
  overrideC: "cccccccc-0019-4000-8000-000000000019",
  alertC: "cccccccc-0020-4000-8000-000000000020",
  emailLogC: "cccccccc-0021-4000-8000-000000000021",
  receiptC: "cccccccc-0022-4000-8000-000000000022",
  parentAccessC: "cccccccc-0023-4000-8000-000000000023",
} as const;

let db: PGlite;

async function asUser<T>(
  userId: string,
  role: "authenticated" | "service_role",
  fn: () => Promise<T>,
): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec(`set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

beforeAll(async () => {
  db = new PGlite();

  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;

    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz,
      created_at timestamptz not null default now()
    );

    create function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;

    grant usage on schema auth to public;
    grant execute on function auth.uid() to public;
  `);

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  expect(files.length).toBeGreaterThanOrEqual(11);

  for (const name of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, name), "utf8").replace(
      /create extension if not exists pgcrypto;/i,
      "-- pgcrypto fourni par Supabase ; gen_random_uuid() est natif sur PostgreSQL 13+",
    );
    await db.exec(sql);
  }

  await db.exec(`
    insert into auth.users (id, email) values
      ('${ID.directorA}', 'directeur-a@example.test'),
      ('${ID.secretaryA}', 'secretariat-a@example.test'),
      ('${ID.directorB}', 'directeur-b@example.test'),
      ('${ID.secretaryB}', 'secretariat-b@example.test'),
      ('${ID.admin}', 'admin@example.test');

    insert into schools (id, name, city, subscription_status) values
      ('${ID.schoolA}', 'École A', 'Cotonou', 'active'),
      ('${ID.schoolB}', 'École B', 'Porto-Novo', 'active');

    insert into profiles (id, school_id, full_name, email, role) values
      ('${ID.directorA}', '${ID.schoolA}', 'Directeur A', 'directeur-a@example.test', 'director'),
      ('${ID.secretaryA}', '${ID.schoolA}', 'Secrétaire A', 'secretariat-a@example.test', 'secretary'),
      ('${ID.directorB}', '${ID.schoolB}', 'Directeur B', 'directeur-b@example.test', 'director'),
      ('${ID.secretaryB}', '${ID.schoolB}', 'Secrétaire B', 'secretariat-b@example.test', 'secretary');

    insert into platform_admins (user_id, email)
      values ('${ID.admin}', 'admin@example.test');

    insert into academic_years (id, school_id, label, start_date, end_date, is_current) values
      ('${ID.yearA}', '${ID.schoolA}', '2025-2026', '2025-09-15', '2026-07-10', true),
      ('${ID.yearB}', '${ID.schoolB}', '2025-2026', '2025-09-15', '2026-07-10', true);

    insert into classes (id, school_id, academic_year_id, name) values
      ('${ID.classA}', '${ID.schoolA}', '${ID.yearA}', 'CM2'),
      ('${ID.classB}', '${ID.schoolB}', '${ID.yearB}', 'CM2');

    insert into students (id, school_id, first_name, last_name, class_id) values
      ('${ID.studentA}', '${ID.schoolA}', 'Koffi', 'Mensah', '${ID.classA}'),
      ('${ID.studentB}', '${ID.schoolB}', 'Ama', 'Dossou', '${ID.classB}');

    insert into guardians (id, school_id, student_id, full_name, phone_e164) values
      ('${ID.guardianA}', '${ID.schoolA}', '${ID.studentA}', 'Parent A', '+2290192735205'),
      ('${ID.guardianB}', '${ID.schoolB}', '${ID.studentB}', 'Parent B', '+2290192735206');

    insert into installments (id, school_id, student_id, label, due_date, amount_xof, position) values
      ('${ID.installmentA}', '${ID.schoolA}', '${ID.studentA}', '1re tranche', '2026-10-01', 50000, 1),
      ('${ID.installmentB}', '${ID.schoolB}', '${ID.studentB}', '1re tranche', '2026-10-01', 50000, 1);

    insert into payments (id, school_id, student_id, paid_at, amount_xof, method, recorded_by) values
      ('${ID.paymentA}', '${ID.schoolA}', '${ID.studentA}', '2026-10-01', 20000, 'cash', '${ID.directorA}'),
      ('${ID.paymentB}', '${ID.schoolB}', '${ID.studentB}', '2026-10-01', 20000, 'cash', '${ID.directorB}');

    insert into payment_receipts (id, school_id, payment_id, token, number)
      values ('${ID.receiptA}', '${ID.schoolA}', '${ID.paymentA}', 'jeton-recu-a-000000000001', 'REC-2026-00001');

    insert into parent_access (id, school_id, guardian_id, phone_e164, code_hash, code_fingerprint)
      values ('${ID.parentAccessA}', '${ID.schoolA}', '${ID.guardianA}', '+2290192735205', 'hash-test', 'empreinte-test');

    insert into email_log (id, school_id, type, status)
      values ('${ID.emailLogA}', '${ID.schoolA}', 'welcome', 'pending');
  `);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("migrations Supabase sur une base vierge", () => {
  it("rejoue 0001 à 0011 sans erreur et crée les tables attendues", async () => {
    const tables = await db.query<{ relname: string; relrowsecurity: boolean }>(`
      select c.relname, c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname
    `);
    const names = tables.rows.map((row) => row.relname);
    expect(names).toEqual(
      expect.arrayContaining([
        "audit_log",
        "email_log",
        "guardians",
        "parent_access",
        "payment_receipts",
        "payments",
        "price_plans",
        "profiles",
        "schools",
        "students",
        "subscriptions",
      ]),
    );
    expect(names.length).toBeGreaterThanOrEqual(30);
  });

  it("active la RLS sur toutes les tables du schéma public", async () => {
    const unprotected = await db.query<{ relname: string }>(`
      select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
      order by c.relname
    `);
    expect(unprotected.rows).toEqual([]);
  });

  it("applique les valeurs par défaut finales (modèles, inscription libre, consentement)", async () => {
    const plan = await db.query<{ licence_xof: number; maintenance_xof: number }>(
      "select licence_xof, maintenance_xof from price_plans where code = 'licence' and version = 1",
    );
    expect(plan.rows[0]).toEqual({ licence_xof: 100000, maintenance_xof: 30000 });

    const consent = await db.query<{ column_default: string }>(`
      select column_default
      from information_schema.columns
      where table_schema = 'public' and table_name = 'guardians'
        and column_name = 'whatsapp_consent'
    `);
    expect(consent.rows[0]?.column_default).toBe("true");
  });
});

describe("RLS : directeur et secrétariat", () => {
  it("isole chaque école en lecture pour les deux rôles", async () => {
    for (const userId of [ID.directorA, ID.secretaryA]) {
      await asUser(userId, "authenticated", async () => {
        const schools = await db.query<{ id: string }>("select id from schools order by id");
        expect(schools.rows.map((row) => row.id)).toEqual([ID.schoolA]);

        const students = await db.query<{ id: string }>("select id from students order by id");
        expect(students.rows.map((row) => row.id)).toEqual([ID.studentA]);

        const payments = await db.query<{ id: string }>("select id from payments order by id");
        expect(payments.rows.map((row) => row.id)).toEqual([ID.paymentA]);

        const profiles = await db.query<{ id: string }>("select id from profiles order by id");
        expect(profiles.rows.map((row) => row.id)).toEqual([ID.directorA, ID.secretaryA]);
      });
    }

    await asUser(ID.secretaryB, "authenticated", async () => {
      const students = await db.query<{ id: string }>("select id from students order by id");
      expect(students.rows.map((row) => row.id)).toEqual([ID.studentB]);
      const schools = await db.query<{ id: string }>("select id from schools order by id");
      expect(schools.rows.map((row) => row.id)).toEqual([ID.schoolB]);
    });
  });

  it("interdit au secrétariat d'écrire les référentiels réservés au directeur", async () => {
    await asUser(ID.secretaryA, "authenticated", async () => {
      await expect(
        db.query(
          `insert into academic_years (school_id, label, start_date, end_date)
           values ($1, '2026-2027', '2026-09-15', '2027-07-10')`,
          [ID.schoolA],
        ),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        db.query(
          `insert into classes (school_id, academic_year_id, name)
           values ($1, $2, 'CE1')`,
          [ID.schoolA, ID.yearA],
        ),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        db.query(
          `insert into fee_items (school_id, class_id, label, amount_xof)
           values ($1, $2, 'Frais test', 10000)`,
          [ID.schoolA, ID.classA],
        ),
      ).rejects.toThrow(/row-level security/i);

      const schoolUpdate = await db.query(
        "update schools set name = 'École piratée' where id = $1",
        [ID.schoolA],
      );
      expect(schoolUpdate.affectedRows).toBe(0);

      const yearDelete = await db.query("delete from academic_years where id = $1", [ID.yearA]);
      expect(yearDelete.affectedRows).toBe(0);

      const ownYears = await db.query<{ id: string }>(
        "select id from academic_years order by id",
      );
      expect(ownYears.rows.map((row) => row.id)).toEqual([ID.yearA]);
    });

    const school = await db.query<{ name: string }>("select name from schools where id = $1", [
      ID.schoolA,
    ]);
    expect(school.rows[0]?.name).toBe("École A");
  });

  it("permet au secrétariat de saisir les données quotidiennes de son école uniquement", async () => {
    await asUser(ID.secretaryA, "authenticated", async () => {
      await db.query(
        `insert into students (id, school_id, first_name, last_name, class_id)
         values ($1, $2, 'Ada', 'Test', $3)`,
        [ID.newStudent, ID.schoolA, ID.classA],
      );

      const guardian = await db.query<{ whatsapp_consent: boolean }>(
        `insert into guardians (id, school_id, student_id, full_name, phone_e164)
         values ($1, $2, $3, 'Parent Test', '+2290192735299')
         returning whatsapp_consent`,
        [ID.newGuardian, ID.schoolA, ID.newStudent],
      );
      expect(guardian.rows[0]?.whatsapp_consent).toBe(true);

      await db.query(
        `insert into installments (id, school_id, student_id, label, due_date, amount_xof, position)
         values ($1, $2, $3, '1re tranche', '2026-11-01', 50000, 1)`,
        [ID.newInstallment, ID.schoolA, ID.newStudent],
      );

      await db.query(
        `insert into payments (id, school_id, student_id, paid_at, amount_xof, method, recorded_by)
         values ($1, $2, $3, '2026-11-01', 20000, 'cash', $4)`,
        [ID.newPayment, ID.schoolA, ID.newStudent, ID.secretaryA],
      );

      const paymentUpdate = await db.query(
        "update payments set amount_xof = 25000 where id = $1",
        [ID.newPayment],
      );
      expect(paymentUpdate.affectedRows).toBe(1);

      const paymentDelete = await db.query("delete from payments where id = $1", [ID.newPayment]);
      expect(paymentDelete.affectedRows).toBe(0);

      await expect(
        db.query(
          `insert into students (school_id, first_name, last_name, class_id)
           values ($1, 'Intrus', 'Autre école', $2)`,
          [ID.schoolB, ID.classB],
        ),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        db.query(
          `insert into payments (school_id, student_id, paid_at, amount_xof, method, recorded_by)
           values ($1, $2, '2026-11-01', 1000, 'cash', $3)`,
          [ID.schoolB, ID.studentB, ID.secretaryA],
        ),
      ).rejects.toThrow(/row-level security/i);
    });

    await db.exec(`
      delete from payments where id = '${ID.newPayment}';
      delete from installments where id = '${ID.newInstallment}';
      delete from guardians where id = '${ID.newGuardian}';
      delete from students where id = '${ID.newStudent}';
    `);
  });

  it("permet au directeur d'écrire les référentiels de son école seulement", async () => {
    await asUser(ID.directorA, "authenticated", async () => {
      await db.query(
        `insert into academic_years (id, school_id, label, start_date, end_date)
         values ($1, $2, '2026-2027', '2026-09-15', '2027-07-10')`,
        [ID.newYear, ID.schoolA],
      );
      await db.query(
        `insert into classes (school_id, academic_year_id, name)
         values ($1, $2, 'CE1')`,
        [ID.schoolA, ID.newYear],
      );
      await db.query(
        `insert into fee_items (school_id, class_id, label, amount_xof)
         values ($1, $2, 'Frais test', 10000)`,
        [ID.schoolA, ID.classA],
      );

      const ownSchool = await db.query(
        "update schools set city = 'Abomey-Calavi' where id = $1",
        [ID.schoolA],
      );
      expect(ownSchool.affectedRows).toBe(1);

      const otherSchool = await db.query(
        "update schools set city = 'Pirate' where id = $1",
        [ID.schoolB],
      );
      expect(otherSchool.affectedRows).toBe(0);

      await expect(
        db.query(
          `insert into academic_years (school_id, label, start_date, end_date)
           values ($1, '2026-2027', '2026-09-15', '2027-07-10')`,
          [ID.schoolB],
        ),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        db.query(
          `insert into classes (school_id, academic_year_id, name)
           values ($1, $2, 'CE2')`,
          [ID.schoolB, ID.yearB],
        ),
      ).rejects.toThrow(/row-level security/i);
    });

    await db.exec(`
      delete from fee_items where label = 'Frais test';
      delete from classes where academic_year_id = '${ID.newYear}';
      delete from academic_years where id = '${ID.newYear}';
      update schools set city = 'Cotonou' where id = '${ID.schoolA}';
    `);
  });

  it("refuse au secrétariat la modification des profils et réserve l'export à l'admin", async () => {
    await asUser(ID.secretaryA, "authenticated", async () => {
      const profileUpdate = await db.query(
        "update profiles set full_name = 'Modifié' where id = $1",
        [ID.directorA],
      );
      expect(profileUpdate.affectedRows).toBe(0);

      const insertAdmin = await db.query(
        `insert into platform_admins (user_id, email) values ($1, 'intrus@example.test')`,
        [ID.directorA],
      ).then(
        () => ({ ok: true }),
        (error: Error) => ({ ok: false, message: error.message }),
      );
      expect(insertAdmin.ok).toBe(false);

      await expect(
        db.query("select public.export_school_data($1)", [ID.schoolA]),
      ).rejects.toThrow(/Accès réservé/);
    });

    await asUser(ID.directorA, "authenticated", async () => {
      await expect(
        db.query("select public.export_school_data($1)", [ID.schoolA]),
      ).rejects.toThrow(/Accès réservé/);
    });
  });

  it("ferme au client les tables serveur et laisse le service_role les lire", async () => {
    await asUser(ID.secretaryA, "authenticated", async () => {
      await expect(db.query("select id from payment_receipts")).rejects.toThrow(
        /permission denied/i,
      );
      await expect(db.query("select id from parent_access")).rejects.toThrow(/permission denied/i);
      const emailLog = await db.query<{ id: string }>("select id from email_log");
      expect(emailLog.rows).toEqual([]);
    });

    await asUser(ID.admin, "authenticated", async () => {
      const schools = await db.query<{ id: string }>("select id from schools order by id");
      expect(schools.rows.map((row) => row.id)).toEqual([ID.schoolA, ID.schoolB]);

      const exported = await db.query<{ data: Record<string, unknown> }>(
        "select public.export_school_data($1) as data",
        [ID.schoolA],
      );
      const data = exported.rows[0]?.data as {
        school: { name: string };
        parent_access: Array<Record<string, unknown>>;
        payment_receipts: Array<{ id: string }>;
      };
      expect(data.school.name).toBe("École A");
      expect(data.parent_access).toHaveLength(1);
      expect(data.parent_access[0]).not.toHaveProperty("code_hash");
      expect(data.parent_access[0]).not.toHaveProperty("code_fingerprint");
      expect(data.payment_receipts.map((row) => row.id)).toEqual([ID.receiptA]);
    });

    await asUser(ID.admin, "service_role", async () => {
      const receipts = await db.query<{ id: string }>("select id from payment_receipts");
      expect(receipts.rows.map((row) => row.id)).toEqual([ID.receiptA]);
      const parentAccess = await db.query<{ id: string }>("select id from parent_access");
      expect(parentAccess.rows.map((row) => row.id)).toEqual([ID.parentAccessA]);
      const emailLog = await db.query<{ id: string }>("select id from email_log");
      expect(emailLog.rows.map((row) => row.id)).toEqual([ID.emailLogA]);
      const students = await db.query<{ id: string }>("select id from students order by id");
      expect(students.rows.map((row) => row.id)).toEqual([ID.studentA, ID.studentB]);
    });
  });

  it("supprime toutes les données d'une école avec delete_school_data pour un admin seulement", async () => {
    await db.exec(`
      insert into auth.users (id, email)
        values ('${ID.directorC}', 'directeur-c@example.test');

      insert into schools (id, name, city, subscription_status)
        values ('${ID.schoolC}', 'École C', 'Parakou', 'active');

      insert into profiles (id, school_id, full_name, email, role)
        values ('${ID.directorC}', '${ID.schoolC}', 'Directeur C', 'directeur-c@example.test', 'director');

      insert into academic_years (id, school_id, label, start_date, end_date, is_current) values
        ('${ID.yearC}', '${ID.schoolC}', '2025-2026', '2025-09-15', '2026-07-10', true);

      insert into classes (id, school_id, academic_year_id, name)
        values ('${ID.classC}', '${ID.schoolC}', '${ID.yearC}', 'CM1');

      insert into students (id, school_id, first_name, last_name, class_id)
        values ('${ID.studentC}', '${ID.schoolC}', 'Élève', 'C', '${ID.classC}');

      insert into guardians (id, school_id, student_id, full_name, phone_e164)
        values ('${ID.guardianC}', '${ID.schoolC}', '${ID.studentC}', 'Parent C', '+2290192735207');

      insert into fee_items (id, school_id, class_id, label, amount_xof)
        values ('${ID.feeC}', '${ID.schoolC}', '${ID.classC}', 'Frais test', 10000);

      insert into installments (id, school_id, student_id, label, due_date, amount_xof, position)
        values ('${ID.installmentC}', '${ID.schoolC}', '${ID.studentC}', '1re tranche', '2026-10-01', 50000, 1);

      insert into adjustments (id, school_id, student_id, amount_xof, reason)
        values ('${ID.adjustmentC}', '${ID.schoolC}', '${ID.studentC}', 5000, 'Remise test');

      insert into payments (id, school_id, student_id, paid_at, amount_xof, method, recorded_by)
        values ('${ID.paymentC}', '${ID.schoolC}', '${ID.studentC}', '2026-10-01', 20000, 'cash', '${ID.directorC}');

      insert into reminders (id, school_id, student_id, installment_id, rule_key, message_text, created_by)
        values ('${ID.reminderC}', '${ID.schoolC}', '${ID.studentC}', '${ID.installmentC}', 'before_due', 'Rappel test', '${ID.directorC}');

      insert into audit_log (id, school_id, user_id, action, entity)
        values ('${ID.auditC}', '${ID.schoolC}', '${ID.directorC}', 'test', 'school');

      insert into school_messaging_settings (school_id) values ('${ID.schoolC}');

      insert into message_templates (id, school_id, rule_key, provider_template_name)
        values ('${ID.templateC}', '${ID.schoolC}', 'before_due', 'rappel_avant_echeance_fr_v1');

      insert into outbox_messages (
        id, school_id, student_id, guardian_id, installment_id, rule_key,
        idempotency_key, scheduled_for, message_text, phone_e164
      ) values (
        '${ID.outboxC}', '${ID.schoolC}', '${ID.studentC}', '${ID.guardianC}', '${ID.installmentC}', 'before_due',
        'idem-test-c', now(), 'Rappel test', '+2290192735207'
      );

      insert into message_events (id, school_id, outbox_message_id, provider_event_id, event_type)
        values ('${ID.eventC}', '${ID.schoolC}', '${ID.outboxC}', 'evt-test-c', 'sent');

      insert into inbound_messages (id, school_id, guardian_id, provider_event_id, body)
        values ('${ID.inboundC}', '${ID.schoolC}', '${ID.guardianC}', 'inb-test-c', 'STOP');

      insert into consent_events (id, school_id, guardian_id, action, source)
        values ('${ID.consentC}', '${ID.schoolC}', '${ID.guardianC}', 'withdrawn', 'inbound');

      insert into subscription_invoices (
        id, school_id, period_start, period_end, amount_xof,
        academic_year_label, is_annual
      ) values (
        '${ID.invoiceC}', '${ID.schoolC}', '2025-09-15', '2026-07-10', 100000,
        '2025-2026', true
      );

      insert into gateway_events (id, school_id, invoice_id, provider_event_id, event_type)
        values ('${ID.gatewayC}', '${ID.schoolC}', '${ID.invoiceC}', 'gw-test-c', 'paid');

      insert into subscriptions (id, school_id, academic_year_id, academic_year_label)
        values ('${ID.subscriptionC}', '${ID.schoolC}', '${ID.yearC}', '2025-2026');

      insert into school_billing_overrides (id, school_id, reason)
        values ('${ID.overrideC}', '${ID.schoolC}', 'Motif de test assez long');

      insert into subscription_alerts (
        id, school_id, subscription_id, academic_year_label, kind, billed_students, actual_students
      ) values (
        '${ID.alertC}', '${ID.schoolC}', '${ID.subscriptionC}', '2025-2026', 'bracket_exceeded', 150, 200
      );

      insert into email_log (id, school_id, type, status)
        values ('${ID.emailLogC}', '${ID.schoolC}', 'welcome', 'pending');

      insert into payment_receipts (id, school_id, payment_id, token, number)
        values ('${ID.receiptC}', '${ID.schoolC}', '${ID.paymentC}', 'jeton-recu-c-000000000001', 'REC-2026-00002');

      insert into parent_access (id, school_id, guardian_id, phone_e164, code_hash, code_fingerprint)
        values ('${ID.parentAccessC}', '${ID.schoolC}', '${ID.guardianC}', '+2290192735207', 'hash-test-c', 'empreinte-test-c');
    `);

    await asUser(ID.directorA, "authenticated", async () => {
      await expect(
        db.query("select public.delete_school_data($1)", [ID.schoolC]),
      ).rejects.toThrow(/Accès réservé/);
    });

    await asUser(ID.admin, "authenticated", async () => {
      await db.query("select public.delete_school_data($1)", [ID.schoolC]);
    });

    const remaining = await db.query<{
      schools: number;
      profiles: number;
      academic_years: number;
      classes: number;
      students: number;
      guardians: number;
      fee_items: number;
      installments: number;
      adjustments: number;
      payments: number;
      reminders: number;
      audit_log: number;
      messaging_settings: number;
      message_templates: number;
      outbox_messages: number;
      message_events: number;
      inbound_messages: number;
      consent_events: number;
      subscription_invoices: number;
      gateway_events: number;
      subscriptions: number;
      school_billing_overrides: number;
      subscription_alerts: number;
      email_log: number;
      payment_receipts: number;
      parent_access: number;
    }>(
      `
        select
          (select count(*)::int from schools where id = $1) as schools,
          (select count(*)::int from profiles where school_id = $1) as profiles,
          (select count(*)::int from academic_years where school_id = $1) as academic_years,
          (select count(*)::int from classes where school_id = $1) as classes,
          (select count(*)::int from students where school_id = $1) as students,
          (select count(*)::int from guardians where school_id = $1) as guardians,
          (select count(*)::int from fee_items where school_id = $1) as fee_items,
          (select count(*)::int from installments where school_id = $1) as installments,
          (select count(*)::int from adjustments where school_id = $1) as adjustments,
          (select count(*)::int from payments where school_id = $1) as payments,
          (select count(*)::int from reminders where school_id = $1) as reminders,
          (select count(*)::int from audit_log where school_id = $1) as audit_log,
          (select count(*)::int from school_messaging_settings where school_id = $1) as messaging_settings,
          (select count(*)::int from message_templates where school_id = $1) as message_templates,
          (select count(*)::int from outbox_messages where school_id = $1) as outbox_messages,
          (select count(*)::int from message_events where school_id = $1) as message_events,
          (select count(*)::int from inbound_messages where school_id = $1) as inbound_messages,
          (select count(*)::int from consent_events where school_id = $1) as consent_events,
          (select count(*)::int from subscription_invoices where school_id = $1) as subscription_invoices,
          (select count(*)::int from gateway_events where school_id = $1) as gateway_events,
          (select count(*)::int from subscriptions where school_id = $1) as subscriptions,
          (select count(*)::int from school_billing_overrides where school_id = $1) as school_billing_overrides,
          (select count(*)::int from subscription_alerts where school_id = $1) as subscription_alerts,
          (select count(*)::int from email_log where school_id = $1) as email_log,
          (select count(*)::int from payment_receipts where school_id = $1) as payment_receipts,
          (select count(*)::int from parent_access where school_id = $1) as parent_access
      `,
      [ID.schoolC],
    );

    expect(Object.values(remaining.rows[0] ?? {}).every((count) => count === 0)).toBe(true);

    const untouched = await db.query<{ count: number }>(
      "select count(*)::int as count from schools where id in ($1, $2)",
      [ID.schoolA, ID.schoolB],
    );
    expect(untouched.rows[0]?.count).toBe(2);
  });
});
