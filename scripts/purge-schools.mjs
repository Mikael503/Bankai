// Purge des écoles dont l'essai est terminé depuis plus de 60 jours et qui n'ont
// jamais réglé leur licence. Aucune écriture par défaut.
//   node scripts/purge-schools.mjs            (dry-run)
//   PURGE_AUTOMATIQUE=true node scripts/purge-schools.mjs --apply
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

const apply = process.argv.slice(2).includes("--apply");
const retention = Number(process.env.DONNEES_CONSERVEES_JOURS_APRES_ESSAI ?? 60);
const retentionDays = Number.isFinite(retention) && retention >= 0 ? Math.trunc(retention) : 60;

if (apply && process.env.PURGE_AUTOMATIQUE !== "true") {
  console.error("Refus : PURGE_AUTOMATIQUE=true est requis pour --apply.");
  process.exit(2);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Variables Supabase absentes : purge impossible.");
  process.exit(2);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

function civilToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Porto-Novo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function addDays(date, days) {
  const value = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const today = civilToday();
const cutoff = addDays(today, -retentionDays);
const activeStatuses = new Set(["active", "to_renew", "past_due"]);

const { data: schools, error } = await supabase
  .from("schools")
  .select("id,name,subscription_status,licence_paid_at,trial_ends_at,deletion_marked_at");
if (error) {
  console.error("Lecture des écoles impossible :", error.message);
  process.exit(1);
}

const candidates = (schools ?? []).filter((school) => {
  if (school.licence_paid_at) return false;
  if (activeStatuses.has(school.subscription_status)) return false;
  if (!school.trial_ends_at) return false;
  return school.trial_ends_at.slice(0, 10) <= cutoff;
});

console.log(`Date du jour : ${today} — seuil de conservation : ${cutoff} (${retentionDays} jours).`);
if (candidates.length === 0) {
  console.log("Aucune école à purger.");
  process.exit(0);
}

for (const school of candidates) {
  console.log(`- ${school.name} (${school.id}) — essai terminé le ${school.trial_ends_at}`);
}

if (!apply) {
  console.log("Dry-run : aucune suppression effectuée. Utiliser --apply avec PURGE_AUTOMATIQUE=true.");
  process.exit(0);
}

for (const school of candidates) {
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id")
    .eq("school_id", school.id);

  const { error: deleteError } = await supabase.rpc("delete_school_data", {
    p_school_id: school.id,
  });
  if (deleteError) {
    console.error(`Échec de la suppression de ${school.id} :`, deleteError.message);
    continue;
  }

  for (const profile of profiles ?? []) {
    const { error: authError } = await supabase.auth.admin.deleteUser(profile.id);
    if (authError) {
      console.error(`Compte Auth ${profile.id} non supprimé :`, authError.message);
    }
  }

  await supabase.from("audit_log").insert({
    user_id: null,
    school_id: null,
    action: "school.purge",
    entity: "school",
    entity_id: school.id,
    details: {
      reason: "essai_termine_sans_licence",
      retentionDays,
      trialEndsAt: school.trial_ends_at,
      schoolName: school.name,
    },
    at: new Date().toISOString(),
  });

  console.log(`École supprimée : ${school.name} (${school.id}).`);
}
