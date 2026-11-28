// Migration V2.1 : aucun appel d'écriture par défaut.
//   node scripts/migrate-v2-1.mjs --dry-run
//   node scripts/migrate-v2-1.mjs --apply --confirm   (feu vert explicite requis)
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const confirmed = args.has("--confirm");

if (apply && !confirmed) {
  console.error("Refus : --apply exige --confirm et un feu vert explicite.");
  process.exit(2);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Variables Supabase absentes : lecture seule impossible.");
  process.exit(2);
}

const sql = readFileSync("supabase/migrations/0007_v2_1.sql", "utf8");
const checksum = createHash("sha256").update(sql).digest("hex");
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function count(table, filter) {
  let query = supabase.from(table).select("id", { count: "exact", head: true });
  if (filter) query = query.eq(filter.column, filter.value);
  const { count: value, error } = await query;
  if (error) return { value: null, error: error.message };
  return { value: value ?? 0, error: null };
}

const counts = {
  schools: await count("schools"),
  academicYears: await count("academic_years"),
  currentAcademicYears: await count("academic_years", { column: "is_current", value: true }),
  activeStudents: await count("students", { column: "status", value: "active" }),
  invoices: await count("subscription_invoices"),
  dueInvoices: await count("subscription_invoices", { column: "status", value: "due" }),
  subscriptions: await count("subscriptions"),
};

const formatCount = (entry) => (entry.value === null ? "table absente" : String(entry.value));
const warnings = [];

if (counts.subscriptions.value !== null && counts.subscriptions.value > 0) {
  warnings.push("- Des abonnements V2.1 existent déjà : le backfill utilisera ON CONFLICT DO NOTHING.");
}
if (counts.currentAcademicYears.value !== null && counts.currentAcademicYears.value < counts.schools.value) {
  warnings.push("- Certaines écoles n’ont pas d’année scolaire courante : le backfill utilisera `ANNEE-A-MIGRER`.");
}
if (counts.dueInvoices.value === null) {
  warnings.push("- Impossible de lire les factures : vérifier les privilèges de la clé service_role.");
}
warnings.push("- Aucun paiement ni envoi réel n’est déclenché par ce script.");
warnings.push("- Le DDL doit être appliqué dans l’éditeur SQL Supabase avant tout `--apply`.");

const report = [
  "# Rapport de migration V2.1",
  "",
  `- généré le : ${new Date().toISOString()}`,
  `- mode : ${apply ? "APPLY" : "DRY-RUN"}`,
  `- migration appliquée : ${apply ? "backfill à vérifier" : "non"}`,
  `- checksum SQL : \`${checksum}\``,
  "",
  "| Comptage | Valeur |",
  "| --- | ---: |",
  `| Écoles | ${formatCount(counts.schools)} |`,
  `| Années scolaires | ${formatCount(counts.academicYears)} |`,
  `| Années scolaires courantes | ${formatCount(counts.currentAcademicYears)} |`,
  `| Élèves actifs | ${formatCount(counts.activeStudents)} |`,
  `| Factures V2 | ${formatCount(counts.invoices)} |`,
  `| Factures dues | ${formatCount(counts.dueInvoices)} |`,
  `| Abonnements V2.1 | ${formatCount(counts.subscriptions)} |`,
  "",
  "## Avertissements",
  "",
  ...warnings,
  "",
].join("\n");

writeFileSync("docs/migration-v2-1.md", report, "utf8");

if (!apply) {
  console.log("Dry-run terminé : aucun appel d’écriture.");
  process.exit(0);
}

if (process.env.MIGRATION_V2_1_CONFIRM !== "APPLIQUER") {
  console.error("Refus : MIGRATION_V2_1_CONFIRM=APPLIQUER est requis pour le backfill.");
  process.exit(2);
}

const { data, error } = await supabase.rpc("apply_v2_1_backfill");
if (error) {
  console.error("Échec du backfill V2.1 :", error.message);
  process.exit(1);
}
console.log("Backfill terminé :", JSON.stringify(data));
