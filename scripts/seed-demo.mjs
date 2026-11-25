import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const target = resolve(process.env.DEMO_STORE_PATH || "./data/demo-store.json");
mkdirSync(dirname(target), { recursive: true });
copyFileSync(resolve("./src/demo/demo-seed.json"), target);

writeFileSync(
  resolve("./.env.local"),
  [
    "NEXT_PUBLIC_DEMO_MODE=1",
    `DEMO_STORE_PATH=${process.env.DEMO_STORE_PATH || "./data/demo-store.json"}`,
    "",
  ].join("\n"),
  "utf8",
);

console.log(`Données de démo écrites dans ${target}`);
console.log("Mode démo activé dans .env.local (1 école, 3 classes, 40 élèves).");
