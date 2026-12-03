import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("supabase/migrations/0008_licence.sql", "utf8");

describe("migration licence V2.2", () => {
  it("crée le plan tarifaire versionné et sa graine à 100 000 / 30 000 FCFA", () => {
    expect(sql).toContain("create table if not exists price_plans");
    expect(sql).toContain("unique (code, version)");
    expect(sql).toContain("values ('licence', 1, 100000, 30000, 12");
  });

  it("ajoute les colonnes de licence et de conservation sur schools", () => {
    for (const column of [
      "whatsapp_phone_e164",
      "director_name",
      "licence_paid_at",
      "maintenance_due_at",
      "deletion_marked_at",
    ]) {
      expect(sql).toContain(column);
    }
    expect(sql).toContain("schools_whatsapp_unique_idx");
    expect(sql).toContain("profiles_email_unique_idx");
  });

  it("crée le journal des e-mails idempotent", () => {
    expect(sql).toContain("create table if not exists email_log");
    expect(sql).toContain("unique (school_id, type)");
    expect(sql).toContain("'deletion_warning_7'");
  });

  it("démarre l'essai à la confirmation de l'e-mail", () => {
    expect(sql).toContain("start_trial_on_confirmation");
    expect(sql).toContain("new.email_confirmed_at is not null");
    expect(sql).toContain("+ 30");
  });

  it("bloque l'outbox pour une école en essai ou en lecture seule", () => {
    expect(sql).toContain("block_outbox_for_inactive_school");
    expect(sql).toContain("v_status = 'trial'");
    expect(sql).toContain("v_status = 'suspended'");
  });

  it("inclut email_log dans l'export et la suppression", () => {
    const exportStart = sql.indexOf("function public.export_school_data");
    const exportEnd = sql.indexOf("create or replace function public.delete_school_data", exportStart);
    expect(sql.slice(exportStart, exportEnd)).toContain("'email_log'");
    const deleteStart = sql.indexOf("function public.delete_school_data");
    const deleteEnd = sql.indexOf("revoke all on function public.export_school_data", deleteStart);
    expect(sql.slice(deleteStart, deleteEnd)).toContain("delete from email_log");
  });
});
