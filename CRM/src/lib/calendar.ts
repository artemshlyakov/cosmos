import "server-only";
import { all } from "./db";
import type { User } from "./auth";
import { empScope, orderScope } from "./queries";
import { addDays, dayStartUtc, localDate } from "./format";

/** Итоги по дням месяца: сколько машин завершено, выручка и начисления сотрудникам */
export function monthOverview(user: User, tz: string, month: string) {
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const fromTs = dayStartUtc(first, tz);
  const toTs = dayStartUtc(next, tz);
  const sc = orderScope(user);
  const es = empScope(user, "e");

  const orders = all<{ finished_at: string; total_kop: number }>(
    `SELECT o.finished_at, o.total_kop FROM orders o WHERE ${sc.sql} AND o.org_id = ? AND o.status = 'done' AND o.finished_at >= ? AND o.finished_at < ?`,
    ...sc.params, user.orgId, fromTs, toTs,
  );
  const entries = all<{ work_at: string; amount_kop: number }>(
    `SELECT p.work_at, p.amount_kop FROM payroll_entries p JOIN employees e ON e.id = p.employee_id WHERE ${es.sql} AND p.org_id = ? AND p.work_at >= ? AND p.work_at < ?`,
    ...es.params, user.orgId, fromTs, toTs,
  );
  const days = new Map<string, { orders: number; revenue: number; accrued: number }>();
  const bucket = (d: string) => days.get(d) ?? (days.set(d, { orders: 0, revenue: 0, accrued: 0 }), days.get(d)!);
  for (const o of orders) { const b = bucket(localDate(o.finished_at, tz)); b.orders++; b.revenue += o.total_kop; }
  for (const e of entries) bucket(localDate(e.work_at, tz)).accrued += e.amount_kop;
  return { days, next };
}

export type DayEmployee = {
  id: number; name: string; earned: number; paid: number;
  shifts: { started_at: string; ended_at: string | null }[];
  orders: { id: number; plate: string; brand: string; model: string; services: string; total_kop: number; earned: number }[];
};

/** Что делал каждый сотрудник за день: смены, помытые машины и сколько заработал */
export function dayDetail(user: User, tz: string, date: string) {
  const fromTs = dayStartUtc(date, tz);
  const toTs = dayStartUtc(addDays(date, 1), tz);
  const es = empScope(user, "e");
  const sc = orderScope(user);

  const emps = new Map<number, DayEmployee>();
  const get = (id: number, name: string) => emps.get(id) ?? (emps.set(id, { id, name, earned: 0, paid: 0, shifts: [], orders: [] }), emps.get(id)!);

  for (const r of all<{ id: number; name: string; amount: number }>(
    `SELECT e.id, e.full_name AS name, SUM(p.amount_kop) AS amount FROM payroll_entries p JOIN employees e ON e.id = p.employee_id
      WHERE ${es.sql} AND p.org_id = ? AND p.work_at >= ? AND p.work_at < ? GROUP BY e.id`, ...es.params, user.orgId, fromTs, toTs)) get(r.id, r.name).earned = r.amount;

  for (const r of all<{ id: number; name: string; amount: number }>(
    `SELECT e.id, e.full_name AS name, SUM(p.amount_kop) AS amount FROM payments p JOIN employees e ON e.id = p.employee_id
      WHERE ${es.sql} AND p.org_id = ? AND p.paid_at >= ? AND p.paid_at < ? GROUP BY e.id`, ...es.params, user.orgId, fromTs, toTs)) get(r.id, r.name).paid = r.amount;

  for (const r of all<{ id: number; name: string; started_at: string; ended_at: string | null }>(
    `SELECT e.id, e.full_name AS name, s.started_at, s.ended_at FROM shifts s JOIN employees e ON e.id = s.employee_id
      WHERE ${es.sql} AND s.org_id = ? AND s.started_at >= ? AND s.started_at < ? ORDER BY s.started_at`, ...es.params, user.orgId, fromTs, toTs)) get(r.id, r.name).shifts.push({ started_at: r.started_at, ended_at: r.ended_at });

  for (const r of all<{ id: number; name: string; oid: number; plate: string; brand: string; model: string; services: string; total_kop: number; earned: number }>(
    `SELECT e.id, e.full_name AS name, o.id AS oid, o.plate, o.brand, o.model, o.total_kop,
            (SELECT group_concat(name, ', ') FROM order_items WHERE order_id = o.id) AS services,
            COALESCE((SELECT SUM(amount_kop) FROM payroll_entries WHERE order_id = o.id), 0) AS earned
       FROM orders o JOIN employees e ON e.id = o.employee_id
      WHERE ${sc.sql} AND o.org_id = ? AND o.status = 'done' AND o.finished_at >= ? AND o.finished_at < ? ORDER BY o.finished_at`,
    ...sc.params, user.orgId, fromTs, toTs)) {
    get(r.id, r.name).orders.push({ id: r.oid, plate: r.plate, brand: r.brand, model: r.model, services: r.services, total_kop: r.total_kop, earned: r.earned });
  }
  return [...emps.values()].sort((a, b) => b.earned - a.earned || a.name.localeCompare(b.name, "ru"));
}
