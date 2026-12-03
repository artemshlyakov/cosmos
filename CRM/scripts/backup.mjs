// Резервная копия базы и фотографий: npm run backup  ->  backups/<дата>/
import { DatabaseSync, backup } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.env.DATA_DIR || "data");
const dbFile = process.env.DATABASE_PATH || path.join(dataDir, "cosmos.db");
if (!fs.existsSync(dbFile)) {
  console.error(`База не найдена: ${dbFile}`);
  process.exit(1);
}
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.resolve("backups", stamp);
fs.mkdirSync(out, { recursive: true });

const db = new DatabaseSync(dbFile);
await backup(db, path.join(out, "cosmos.db"));
db.close();

const uploads = path.join(dataDir, "uploads");
if (fs.existsSync(uploads)) fs.cpSync(uploads, path.join(out, "uploads"), { recursive: true });
console.log(`Копия сохранена: ${out}`);
