import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("supabase/migrations/0010_parent_access.sql", "utf8");

describe("migration 0010 : espace parent", () => {
  it("crée la table parent_access avec le hachage, l'empreinte et le verrou", () => {
    expect(sql).toContain("create table if not exists parent_access");
    for (const column of [
      "school_id uuid not null references schools(id) on delete cascade",
      "guardian_id uuid not null references guardians(id) on delete cascade",
      "phone_e164 text not null",
      "code_hash text not null",
      "code_fingerprint text not null unique",
      "created_at timestamptz",
      "revoked_at timestamptz",
      "last_used_at timestamptz",
      "failed_attempts integer not null default 0",
      "locked_until timestamptz",
      "unique (school_id, guardian_id)",
    ]) {
      expect(sql).toContain(column);
    }
  });

  it("ferme la table au client et la réserve au service role", () => {
    expect(sql).toContain("alter table parent_access enable row level security;");
    expect(sql).toContain("revoke all on table parent_access from anon, authenticated;");
    expect(sql).toContain(
      "grant select, insert, update, delete on table parent_access to service_role;",
    );
  });

  it("exporte les accès sans hachage ni empreinte et les supprime avec l'école", () => {
    expect(sql).toContain("'parent_access'");
    expect(sql).toContain("to_jsonb(a) - 'code_hash' - 'code_fingerprint'");
    expect(sql).toContain("delete from parent_access where school_id = p_school_id;");
    expect(sql).toContain("function public.export_school_data");
    expect(sql).toContain("function public.delete_school_data");
  });
});
