// Демо-данные для знакомства с системой: node scripts/seed-demo.mjs
// Идемпотентно: существующие услуги, боксы и сотрудники с теми же названиями не дублируются.
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const dataDir = path.resolve(process.env.DATA_DIR || "data");
const db = new DatabaseSync(process.env.DATABASE_PATH || path.join(dataDir, "cosmos.db"));
db.exec("PRAGMA foreign_keys = ON");

const org = db.prepare("SELECT id FROM organizations LIMIT 1").get();
const dept = db.prepare("SELECT id FROM departments WHERE org_id = ? ORDER BY id LIMIT 1").get(org?.id);
if (!org || !dept) {
  console.error("Сначала пройдите первичную настройку в браузере.");
  process.exit(1);
}

const services = [
  ["Мойка кузова бесконтактная", "Мойка", 80000, 25],
  ["Комплексная мойка", "Мойка", 150000, 45],
  ["Мойка кузова + салон", "Мойка", 220000, 60],
  ["Мойка двигателя", "Мойка", 120000, 30],
  ["Мойка днища", "Мойка", 90000, 30],
  ["Чернение резины", "Уход", 30000, 10],
  ["Полировка кузова", "Детейлинг", 1200000, 240],
  ["Химчистка салона", "Детейлинг", 650000, 180],
  ["Химчистка сидений", "Детейлинг", 350000, 90],
  ["Керамическое покрытие", "Детейлинг", 2500000, 300],
  ["Полировка фар", "Детейлинг", 250000, 60],
  ["Озонация салона", "Уход", 150000, 30],
];
const bays = ["Бокс 1", "Бокс 2", "Бокс 3", "Бокс 4"];
// [имя, телефон, фикс за смену (коп), процент (б.п.)]
const staff = [
  ["Алексей Смирнов", "+7 900 111-22-01", 0, 2500],
  ["Дмитрий Ковалёв", "+7 900 111-22-02", 100000, 1000],
  ["Сергей Орлов", "+7 900 111-22-03", 150000, 0],
  ["Максим Белов", "+7 900 111-22-04", 50000, 1500],
  ["Игорь Фролов", "+7 900 111-22-05", 0, 3000],
];

let added = { services: 0, bays: 0, staff: 0 };
for (const [n, c, p, m] of services) {
  const r = db.prepare("INSERT OR IGNORE INTO services (org_id, name, category, price_kop, norm_minutes) VALUES (?,?,?,?,?)").run(org.id, n, c, p, m);
  added.services += Number(r.changes);
}
for (const n of bays) {
  const r = db.prepare("INSERT OR IGNORE INTO bays (org_id, department_id, name) VALUES (?,?,?)").run(org.id, dept.id, n);
  added.bays += Number(r.changes);
}
const now = new Date().toISOString();
for (const [n, ph, fixed, bp] of staff) {
  if (db.prepare("SELECT 1 FROM employees WHERE org_id = ? AND full_name = ?").get(org.id, n)) continue;
  const e = db.prepare("INSERT INTO employees (org_id, department_id, full_name, phone) VALUES (?,?,?,?)").run(org.id, dept.id, n, ph);
  db.prepare("INSERT INTO payroll_rules (org_id, employee_id, fixed_per_shift_kop, percent_bp, valid_from) VALUES (?,?,?,?,?)").run(org.id, e.lastInsertRowid, fixed, bp, now);
  added.staff++;
}
console.log("Добавлено:", added);
