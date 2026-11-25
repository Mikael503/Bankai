import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const command = process.argv[2];
const schoolId = process.argv[3];
const storePath = resolve(process.env.DEMO_STORE_PATH || "./data/demo-store.json");

if (!command || !["export", "delete"].includes(command)) {
  console.error("Usage : npm run export:school -- <school-id> | npm run delete:school -- <school-id>");
  process.exit(1);
}
if (!schoolId) {
  console.error("Identifiant de l'école manquant.");
  process.exit(1);
}
if (!existsSync(storePath)) {
  console.error(`Aucune base locale trouvée : ${storePath}. Lancez d'abord npm run seed:demo.`);
  process.exit(1);
}

const database = JSON.parse(readFileSync(storePath, "utf8"));
const fields = [
  "schools",
  "profiles",
  "academicYears",
  "classes",
  "students",
  "guardians",
  "feeItems",
  "installments",
  "adjustments",
  "payments",
  "reminders",
  "auditLog",
];
const belongsToSchool = (item) => item.schoolId === schoolId || item.id === schoolId;

if (command === "export") {
  const exported = Object.fromEntries(
    fields.map((field) => [field, (database[field] ?? []).filter(belongsToSchool)]),
  );
  const output = resolve(`./export-${schoolId}.json`);
  writeFileSync(output, JSON.stringify(exported, null, 2), "utf8");
  console.log(`Export écrit dans ${output}`);
} else {
  for (const field of fields) {
    database[field] = (database[field] ?? []).filter((item) => !belongsToSchool(item));
  }
  database.platformAdmins = (database.platformAdmins ?? []).filter((item) => item.userId !== schoolId);
  writeFileSync(storePath, JSON.stringify(database, null, 2), "utf8");
  console.log(`Données de l'école ${schoolId} supprimées de la base locale.`);
}
