// Creates a separate local copy. Never resets accounts in the original database.
import { DatabaseSync, backup } from 'node:sqlite';
import { randomBytes, scryptSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = path.join(root, '.preview', 'data');
fs.mkdirSync(target, { recursive: true });
const dbPath = path.join(target, 'cosmos.db');
if (fs.existsSync(dbPath)) {
  console.log('Локальная копия уже существует. Доступ: .preview/access.json');
  process.exit(0);
}
const sourcePath = path.join(root, 'CRM', 'data', 'cosmos.db');
const fromArchive = fs.existsSync(sourcePath);
if (fromArchive) {
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  await backup(source, dbPath);
  source.close();
}
const uploads = path.join(root, 'CRM', 'data', 'uploads');
if (fs.existsSync(uploads)) fs.cpSync(uploads, path.join(target, 'uploads'), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys=ON;');
if (!fromArchive) {
  db.exec('CREATE TABLE schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  for (const file of fs.readdirSync(path.join(root, 'CRM/migrations')).filter(f => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(root, 'CRM/migrations', file), 'utf8'));
    db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(file, new Date().toISOString());
  }
  db.exec("INSERT INTO organizations (name) VALUES ('COSMOS Демо'); INSERT INTO departments (org_id, name) VALUES (1, 'Автомойка'); INSERT INTO settings VALUES (1, 'timezone', 'Europe/Moscow'); INSERT INTO profiles (org_id,login,password_hash,full_name,role) VALUES (1,'owner','pending','Демо-владелец','owner');");
}
db.exec('DELETE FROM sessions;');
const owner = db.prepare("SELECT id FROM profiles WHERE role='owner' ORDER BY id LIMIT 1").get();
if (!owner) throw new Error('В исходной базе нет владельца. Используйте первую настройку на чистой базе.');
const password = randomBytes(15).toString('base64url');
const salt = randomBytes(16);
const hash = `scrypt$${salt.toString('hex')}$${scryptSync(password, salt, 64).toString('hex')}`;
db.prepare('UPDATE profiles SET password_hash=?, active=1 WHERE id=?').run(hash, owner.id);
const { login } = db.prepare('SELECT login FROM profiles WHERE id=?').get(owner.id);
db.close();
fs.writeFileSync(path.join(root, '.preview', 'access.json'), JSON.stringify({ url: 'http://localhost:3000', login, password }, null, 2));
if (!fromArchive) {
  const seeded = spawnSync(process.execPath, ['scripts/seed-demo.mjs'], { cwd: path.join(root, 'CRM'), stdio: 'inherit', env: { ...process.env, DATA_DIR: target, DATABASE_PATH: dbPath } });
  if (seeded.status !== 0) throw new Error('Не удалось заполнить демо-справочники');
}
console.log('Готова отдельная локальная копия базы. Доступ записан в .preview/access.json (исключён из Git).');
