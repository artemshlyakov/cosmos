// Демо-история работы мойки за последние N дней: клиенты, заказы, смены, начисления и выплаты.
// Запуск: node scripts/seed-history.mjs [дней=45]
// Требует уже выполненной первичной настройки и демо-справочника (scripts/seed-demo.mjs).
// Все созданные заказы помечены комментарием «демо-данные». Скрипт ничего не удаляет.
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const days = Math.min(120, Math.max(7, Number(process.argv[2]) || 45));
const dataDir = path.resolve(process.env.DATA_DIR || "data");
const db = new DatabaseSync(process.env.DATABASE_PATH || path.join(dataDir, "cosmos.db"));
db.exec("PRAGMA foreign_keys = ON");

const org = db.prepare("SELECT id FROM organizations LIMIT 1").get()?.id;
const dept = db.prepare("SELECT id FROM departments WHERE org_id = ? ORDER BY id LIMIT 1").get(org)?.id;
if (!org || !dept) { console.error("Сначала пройдите первичную настройку."); process.exit(1); }

const names = ["Алексей Смирнов", "Дмитрий Ковалёв", "Сергей Орлов", "Игорь Фролов", "Максим Белов"];
const staff = db.prepare(`SELECT id, full_name FROM employees WHERE org_id = ? AND full_name IN (${names.map(() => "?").join(",")})`).all(org, ...names);
const bays = db.prepare("SELECT id FROM bays WHERE org_id = ? AND active = 1 ORDER BY id").all(org).map((b) => b.id);
const services = db.prepare("SELECT id, name, price_kop, norm_minutes FROM services WHERE org_id = ? AND active = 1").all(org);
if (staff.length === 0 || bays.length === 0 || services.length === 0) { console.error("Нет демо-справочника: запустите scripts/seed-demo.mjs."); process.exit(1); }

// детерминированный генератор, чтобы повторный запуск давал похожие данные
let seed = 20261023;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const ri = (n) => Math.floor(rnd() * n);
const pick = (a) => a[ri(a.length)];

const firstNames = ["Алексей", "Дмитрий", "Сергей", "Андрей", "Михаил", "Иван", "Николай", "Павел", "Владимир", "Роман", "Анна", "Мария", "Елена", "Ольга", "Татьяна"];
const lastNames = ["Иванов", "Петров", "Сидоров", "Кузнецов", "Попов", "Васильев", "Морозов", "Волков", "Соловьёв", "Лебедев", "Новиков", "Зайцев"];
const cars = [["Toyota", "Camry"], ["Toyota", "RAV4"], ["Kia", "Rio"], ["Kia", "Sportage"], ["Hyundai", "Solaris"], ["Hyundai", "Creta"], ["Lada", "Vesta"], ["Lada", "Granta"],
  ["BMW", "X5"], ["BMW", "320i"], ["Mercedes-Benz", "E200"], ["Volkswagen", "Polo"], ["Skoda", "Octavia"], ["Nissan", "Qashqai"], ["Haval", "Jolion"], ["Mazda", "CX-5"]];
const colors = ["белый", "чёрный", "серый", "серебристый", "синий", "красный"];
const letters = "АВЕКМНОРСТУХ";
const regions = ["77", "97", "99", "177", "50", "150", "78", "52"];
const plate = () => `${pick([...letters])}${String(100 + ri(900))}${pick([...letters])}${pick([...letters])}${pick(regions)}`;

// пул клиентов: у каждого 1–2 машины; часть приезжает регулярно
const clients = Array.from({ length: 26 }, () => {
  const id = db.prepare("INSERT INTO customers (org_id, name, phone) VALUES (?, ?, ?)")
    .run(org, `${pick(firstNames)} ${pick(lastNames)}`, `+7 9${String(10 + ri(90))} ${String(100 + ri(900))}-${String(10 + ri(90))}-${String(10 + ri(90))}`).lastInsertRowid;
  const own = Array.from({ length: 1 + ri(2) }, () => ({ plate: plate(), car: pick(cars), color: pick(colors) }));
  return { id: Number(id), own, weight: 1 + ri(4) };
});
const weighted = clients.flatMap((c) => Array(c.weight).fill(c));

const rules = new Map(db.prepare("SELECT employee_id, fixed_per_shift_kop, percent_bp FROM payroll_rules WHERE service_id IS NULL AND valid_to IS NULL").all().map((r) => [r.employee_id, r]));
let number = db.prepare("SELECT COALESCE(MAX(number), 0) AS n FROM orders WHERE org_id = ?").get(org).n;

const ins = {
  order: db.prepare(`INSERT INTO orders (org_id, department_id, number, plate, brand, model, color, customer_id, bay_id, employee_id, status, received_at, started_at, finished_at, total_kop, comment)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'демо-данные')`),
  item: db.prepare("INSERT INTO order_items (order_id, service_id, name, price_kop, qty, norm_minutes) VALUES (?, ?, ?, ?, 1, ?)"),
  ev: db.prepare("INSERT INTO order_events (order_id, kind, detail, created_at) VALUES (?, ?, ?, ?)"),
  shift: db.prepare("INSERT INTO shifts (org_id, department_id, employee_id, bay_id, started_at, ended_at, orders_count, earned_kop) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"),
  entry: db.prepare("INSERT INTO payroll_entries (org_id, employee_id, shift_id, order_id, kind, amount_kop, basis, rate_bp, work_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"),
  pay: db.prepare("INSERT INTO payments (org_id, employee_id, amount_kop, paid_at, note) VALUES (?, ?, ?, ?, ?)"),
};
const rub = (k) => `${(k / 100).toLocaleString("ru-RU")} ₽`;

const now = new Date();
let created = 0, cancelled = 0;
db.exec("BEGIN");
try {
  for (let d = days; d >= 1; d--) {
    const day = new Date(now); day.setDate(day.getDate() - d);
    const dow = day.getDay();
    const onDuty = staff.filter(() => rnd() < (dow === 0 || dow === 6 ? 0.85 : 0.6));
    if (onDuty.length === 0) onDuty.push(staff[0]);
    const orderCount = (dow === 0 || dow === 6 ? 6 : 3) + ri(5);

    // смены: 9:00–20:00 по времени сервера
    const shifts = onDuty.map((e) => {
      const s = new Date(day); s.setHours(9, ri(20), 0, 0);
      const en = new Date(day); en.setHours(19 + ri(2), ri(40), 0, 0);
      const rule = rules.get(e.id);
      const sid = Number(ins.shift.run(org, dept, e.id, pick(bays), s.toISOString(), en.toISOString(), 0, 0).lastInsertRowid);
      return { e, sid, s, en, rule, count: 0, earned: 0 };
    });

    for (let i = 0; i < orderCount; i++) {
      const c = pick(weighted);
      const v = pick(c.own);
      const sh = pick(shifts);
      const basket = [pick(services)];
      if (rnd() < 0.4) { const extra = pick(services); if (extra.id !== basket[0].id) basket.push(extra); }
      const total = basket.reduce((a, x) => a + x.price_kop, 0);
      const norm = basket.reduce((a, x) => a + x.norm_minutes, 0);
      // пик загрузки 11:00–17:00
      const hour = rnd() < 0.7 ? 11 + ri(6) : 9 + ri(10);
      const finish = new Date(day); finish.setHours(hour, ri(60), 0, 0);
      const spent = Math.max(15, Math.round(norm * (0.8 + rnd() * 0.5)));
      const start = new Date(finish.getTime() - spent * 60000);
      const recv = new Date(start.getTime() - (5 + ri(25)) * 60000);
      number++;
      const isCancelled = rnd() < 0.04;
      const status = isCancelled ? "cancelled" : "done";
      const oid = Number(ins.order.run(org, dept, number, v.plate, v.car[0], v.car[1], v.color, c.id, pick(bays), sh.e.id, status,
        recv.toISOString(), isCancelled ? null : start.toISOString(), finish.toISOString(), total).lastInsertRowid);
      for (const s of basket) ins.item.run(oid, s.id, s.name, s.price_kop, s.norm_minutes);
      ins.ev.run(oid, "created", `Принят автомобиль ${v.plate}`, recv.toISOString());
      if (isCancelled) { ins.ev.run(oid, "cancelled", "Клиент уехал", finish.toISOString()); cancelled++; continue; }
      ins.ev.run(oid, "started", "Работа начата", start.toISOString());
      ins.ev.run(oid, "done", `Завершён. Итог ${rub(total)}`, finish.toISOString());
      const bp = sh.rule?.percent_bp ?? 0;
      if (bp > 0) {
        const amount = Math.round((total * bp) / 10000);
        ins.entry.run(org, sh.e.id, sh.sid, oid, "percent", amount, `Заказ №${number}: ${rub(total)} × ${bp / 100} % = ${rub(amount)}`, bp, finish.toISOString());
        sh.earned += amount;
      }
      sh.count++; created++;
    }

    // закрытие смен: фикс за смену и итоги
    for (const sh of shifts) {
      const fixed = sh.rule?.fixed_per_shift_kop ?? 0;
      if (fixed > 0) {
        ins.entry.run(org, sh.e.id, sh.sid, null, "shift_fixed", fixed, `Фиксированная ставка за смену №${sh.sid}: ${rub(fixed)}`, null, sh.en.toISOString());
        sh.earned += fixed;
      }
      db.prepare("UPDATE shifts SET orders_count = ?, earned_kop = ? WHERE id = ?").run(sh.count, sh.earned, sh.sid);
    }
  }

  // выплаты: всё, что начислено раньше чем 6 дней назад, считаем выплаченным (еженедельно по субботам — одной суммой)
  const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 6);
  for (const e of staff) {
    const owed = db.prepare(`SELECT COALESCE(SUM(amount_kop),0) AS a FROM payroll_entries WHERE employee_id = ? AND work_at < ?
      AND work_at > COALESCE((SELECT MAX(paid_at) FROM payments WHERE employee_id = ? AND note LIKE 'Расчёт%'), '1970')`).get(e.id, cutoff.toISOString(), e.id).a;
    if (owed > 0) ins.pay.run(org, e.id, owed, cutoff.toISOString(), "Расчёт за период (демо-данные)");
  }
  db.exec("COMMIT");
} catch (err) {
  db.exec("ROLLBACK");
  throw err;
}
console.log(`Готово: завершённых заказов ${created}, отменённых ${cancelled}, клиентов ${clients.length}, сотрудников в данных ${staff.length}.`);
