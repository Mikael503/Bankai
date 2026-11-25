import { normalizeBeninPhone, phoneConfigFromEnv } from "./phone";
import type { ImportRow } from "@/lib/types";

export const CSV_HEADERS = ["nom", "prenom", "classe", "nom_parent", "telephone_parent"] as const;

export function parseCsv(text: string, delimiter?: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const separator = delimiter ?? ((cleaned.split("\n")[0]?.match(/;/g)?.length ?? 0) >= (cleaned.split("\n")[0]?.match(/,/g)?.length ?? 0) ? ";" : ",");

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let index = 0; index < cleaned.length; index += 1) {
    const char = cleaned[index];
    if (inQuotes) {
      if (char === '"' && cleaned[index + 1] === '"') {
        currentField += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === separator) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && cleaned[index + 1] === "\n") index += 1;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }
  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
  return rows;
}

function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const HEADER_ALIASES: Record<string, (typeof CSV_HEADERS)[number]> = {
  nom: "nom",
  prenom: "prenom",
  classe: "classe",
  nom_parent: "nom_parent",
  nomduparent: "nom_parent",
  telephone_parent: "telephone_parent",
  tel_parent: "telephone_parent",
  telephone: "telephone_parent",
  portable: "telephone_parent",
};

export function parseImportRows(text: string, config = phoneConfigFromEnv()): ImportRow[] {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error("Le fichier CSV est vide.");

  const headerIndex = rows.findIndex((row) =>
    row.some((cell) => normalizeHeader(cell) === "nom") && row.some((cell) => normalizeHeader(cell) === "prenom"),
  );
  if (headerIndex < 0) throw new Error("En-tête introuvable. Utilisez le modèle téléchargeable.");

  const headers = rows[headerIndex].map((cell) => HEADER_ALIASES[normalizeHeader(cell)]);
  const missing = CSV_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    throw new Error(`Colonnes manquantes : ${missing.join(", ")}.`);
  }

  const results: ImportRow[] = [];
  const seen = new Map<string, number>();

  rows.slice(headerIndex + 1).forEach((row, offset) => {
    const line = headerIndex + offset + 2;
    const get = (header: (typeof CSV_HEADERS)[number]) => row[headers.indexOf(header)]?.trim() ?? "";
    const item: ImportRow = {
      line,
      lastName: get("nom"),
      firstName: get("prenom"),
      className: get("classe"),
      guardianName: get("nom_parent"),
      guardianPhone: get("telephone_parent"),
    };

    if (!item.lastName || !item.firstName || !item.className || !item.guardianName || !item.guardianPhone) {
      item.error = "Toutes les colonnes sont obligatoires.";
    } else {
      const phone = normalizeBeninPhone(item.guardianPhone, config);
      if (!phone.ok) item.error = phone.error;
    }

    const key = `${item.lastName}|${item.firstName}|${item.className}`.toLowerCase();
    if (!item.error && seen.has(key)) {
      item.duplicateOf = seen.get(key);
      item.error = `Doublon de la ligne ${seen.get(key)} (même nom et même classe).`;
    } else if (!item.error) {
      seen.set(key, line);
    }

    results.push(item);
  });

  return results;
}

function escapeCell(value: string | number): string {
  const text = String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const lines = [headers.map(escapeCell).join(";"), ...rows.map((row) => row.map(escapeCell).join(";"))];
  return `\uFEFF${lines.join("\r\n")}`;
}

export const CSV_TEMPLATE = `${CSV_HEADERS.join(";")}\r\nDoe;Jean;6e;Mme Doe;01 96 12 34 56`;
