import "server-only";
import { all, get } from "./db";
import type { User } from "./auth";
import { addDays, dayStartUtc, localDate, normalizePlate } from "./format";

/** Ограничение выборки заказов правами: владелец — всё, админ — подразделение, мойщик — свои заказы */
export function orderScope(user: User, a = "o"): { sql: string; params: number[] } {
  if (user.role === "owner") return { sql: "1=1", params: [] };
  if (user.role === "admin") return { sql: `${a}.department_id = ?`, params: [user.departmentId ?? -1] };
  return { sql: `${a}.department_id = ? AND ${a}.employee_id = ?`, params: [user.departmentId ?? -1, user.employeeId ?? -1] };
}

export function empScope(user: User, a = "e"): { sql: string; params: number[] } {
  if (user.role === "owner") return { sql: "1=1", params: [] };
  if (user.role === "admin") return { sql: `${a}.department_id = ?`, params: [user.departmentId ?? -1] };
  return { sql: `${a}.id = ?`, params: [user.employeeId ?? -1] };
}

export function deptScopeSql(user: User, col: string): { sql: string; params: number[] } {
  if (user.role === "owner") return { sql: "1=1", params: [] };
  return { sql: `${col} = ?`, params: [user.departmentId ?? -1] };
}

export type OrderListRow = {
  id: number; number: number; plate: string; brand: string; model: string; color: string | null; status: string;
  received_at: string; started_at: string | null; finished_at: string | null; total_kop: number;
  customer_name: string | null; phone: string | null; bay_name: string | null; employee_name: string | null; services: string | null;
  bay_id: number | null; employee_id: number | null; norm_minutes: number;
};

const ORDER_SELECT = `
  SELECT o.id, o.number, o.plate, o.brand, o.model, o.color, o.status, o.bay_id, o.employee_id, o.received_at, o.started_at, o.finished_at, o.total_kop,
         c.name AS customer_name, c.phone AS phone, b.name AS bay_name, e.full_name AS employee_name,
         (SELECT group_concat(name, ', ') FROM order_items WHERE order_id = o.id) AS services,
         (SELECT COALESCE(SUM(norm_minutes * qty), 0) FROM order_items WHERE order_id = o.id) AS norm_minutes
    FROM orders o
    LEFT JOIN customers c ON c.id = o.customer_id
    LEFT JOIN bays b ON b.id = o.bay_id
    LEFT JOIN employees e ON e.id = o.employee_id`;

export function listOrders(user: User, opts: { q?: string; status?: string; limit?: number; offset?: number }) {
  const sc = orderScope(user);
  const where = [sc.sql];
  const params: (string | number)[] = [...sc.params];
  where.push("o.org_id = ?"); params.push(user.orgId);
  if (opts.status && ["waiting", "in_progress", "done", "cancelled"].includes(opts.status)) {
    where.push("o.status = ?"); params.push(opts.status);
  } else if (opts.status === "active") {
    where.push("o.status IN ('waiting','in_progress')");
  }
  if (opts.q) {
    const q = opts.q.trim();
    const plate = normalizePlate(q);
    where.push("(o.plate LIKE ? OR lower(c.name) LIKE ? OR c.phone LIKE ? OR CAST(o.number AS TEXT) = ?)");
    params.push(`%${plate}%`, `%${q.toLowerCase()}%`, `%${q.replace(/[^\d+]/g, "")}%`, q.replace(/^№/, ""));
  }
  const limit = opts.limit ?? 30;
  const rows = all<OrderListRow>(
    `${ORDER_SELECT} WHERE ${where.join(" AND ")} ORDER BY o.received_at DESC, o.id DESC LIMIT ? OFFSET ?`,
    ...params, limit + 1, opts.offset ?? 0,
  );
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}

export type BayRow = {
  id: number; name: string; department_id: number; maintenance: number;
  order_id: number | null; plate: string | null; brand: string | null; model: string | null; status: string | null;
  started_at: string | null; received_at: string | null; employee_name: string | null; services: string | null; order_number: number | null;
};

export function listBays(user: User): BayRow[] {
  const sc = deptScopeSql(user, "b.department_id");
  return all<BayRow>(
    `SELECT b.id, b.name, b.department_id, b.maintenance,
            o.id AS order_id, o.number AS order_number, o.plate, o.brand, o.model, o.status, o.started_at, o.received_at,
            e.full_name AS employee_name,
            (SELECT group_concat(name, ', ') FROM order_items WHERE order_id = o.id) AS services
       FROM bays b
       LEFT JOIN orders o ON o.bay_id = b.id AND o.status IN ('waiting','in_progress')
       LEFT JOIN employees e ON e.id = o.employee_id
      WHERE b.org_id = ? AND b.active = 1 AND ${sc.sql}
      ORDER BY b.department_id, b.name COLLATE NOCASE`,
    user.orgId, ...sc.params,
  );
}

export function bayState(b: BayRow): "free" | "busy" | "maintenance" {
  if (b.maintenance) return "maintenance";
  return b.order_id ? "busy" : "free";
}

export function listServices(orgId: number, onlyActive = true) {
  return all<{ id: number; name: string; description: string | null; category: string; price_kop: number; norm_minutes: number; active: number }>(
    `SELECT id, name, description, category, price_kop, norm_minutes, active FROM services
      WHERE org_id = ? ${onlyActive ? "AND active = 1" : ""} ORDER BY category COLLATE NOCASE, name COLLATE NOCASE`,
    orgId,
  );
}

export function listEmployees(user: User, onlyActive = false) {
  const sc = empScope(user);
  return all<{ id: number; full_name: string; phone: string | null; active: number; department_id: number; department_name: string; role: string | null; login: string | null }>(
    `SELECT e.id, e.full_name, e.phone, e.active, e.department_id, d.name AS department_name, p.role, p.login
       FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN profiles p ON p.id = e.profile_id
      WHERE e.org_id = ? AND ${sc.sql} ${onlyActive ? "AND e.active = 1" : ""}
      ORDER BY e.active DESC, e.full_name COLLATE NOCASE`,
    user.orgId, ...sc.params,
  );
}

export function dayRange(tz: string, date?: string) {
  const d = date ?? localDate(new Date(), tz);
  return { date: d, from: dayStartUtc(d, tz), to: dayStartUtc(addDays(d, 1), tz) };
}

export function dashboard(user: User, tz: string) {
  const today = dayRange(tz);
  const sc = orderScope(user);
  const base = [today.from, today.to];

  const received = get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM orders o WHERE ${sc.sql} AND o.org_id = ? AND o.status <> 'cancelled' AND o.received_at >= ? AND o.received_at < ?`,
    ...sc.params, user.orgId, ...base,
  )!.c;
  const done = get<{ c: number; s: number }>(
    `SELECT COUNT(*) AS c, COALESCE(SUM(o.total_kop),0) AS s FROM orders o WHERE ${sc.sql} AND o.org_id = ? AND o.status = 'done' AND o.finished_at >= ? AND o.finished_at < ?`,
    ...sc.params, user.orgId, ...base,
  )!;
  const active = get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM orders o WHERE ${sc.sql} AND o.org_id = ? AND o.status IN ('waiting','in_progress')`,
    ...sc.params, user.orgId,
  )!.c;

  const es = empScope(user, "e");
  const accrual = get<{ s: number }>(
    `SELECT COALESCE(SUM(pe.amount_kop),0) AS s FROM payroll_entries pe JOIN employees e ON e.id = pe.employee_id
      WHERE ${es.sql} AND pe.org_id = ? AND pe.work_at >= ? AND pe.work_at < ?`,
    ...es.params, user.orgId, ...base,
  )!.s;

  const bays = listBays(user);
  const onShift = all<{ shift_id: number; employee_id: number; full_name: string; started_at: string; bay_name: string | null }>(
    `SELECT s.id AS shift_id, e.id AS employee_id, e.full_name, s.started_at, b.name AS bay_name
       FROM shifts s JOIN employees e ON e.id = s.employee_id LEFT JOIN bays b ON b.id = s.bay_id
      WHERE s.ended_at IS NULL AND s.org_id = ? AND ${es.sql} ORDER BY s.started_at`,
    user.orgId, ...es.params,
  );
  const recent = listOrders(user, { limit: 8 }).rows;
  // активные заказы: сначала те, что в работе (давно начатые выше), затем ожидающие
  const working = listOrders(user, { status: "active", limit: 30 }).rows
    .sort((a, b) => (a.status === b.status ? (a.started_at ?? a.received_at).localeCompare(b.started_at ?? b.received_at) : a.status === "in_progress" ? -1 : 1));

  // выручка по дням за последние 14 суток
  const first = addDays(today.date, -13);
  const rows = all<{ finished_at: string; total_kop: number }>(
    `SELECT o.finished_at, o.total_kop FROM orders o WHERE ${sc.sql} AND o.org_id = ? AND o.status = 'done' AND o.finished_at >= ? AND o.finished_at < ?`,
    ...sc.params, user.orgId, dayStartUtc(first, tz), today.to,
  );
  const byDay = new Map<string, number>();
  for (let i = 0; i < 14; i++) byDay.set(addDays(first, i), 0);
  for (const r of rows) {
    const k = localDate(r.finished_at, tz);
    byDay.set(k, (byDay.get(k) ?? 0) + r.total_kop);
  }
  const series = [...byDay].map(([date, revenue]) => ({ date, revenue: revenue / 100 }));

  return { received, doneCount: done.c, revenue: done.s, avg: done.c ? Math.round(done.s / done.c) : 0, active, accrual, bays, onShift, recent, working, series };
}

/** Начислено, выплачено и задолженность по сотруднику. Начисления и выплаты считаются раздельно. */
export function balance(employeeId: number, from?: string, to?: string) {
  const range = from && to ? " AND {c} >= ? AND {c} < ?" : "";
  const p = from && to ? [from, to] : [];
  const accrued = get<{ s: number }>(
    `SELECT COALESCE(SUM(amount_kop),0) AS s FROM payroll_entries WHERE employee_id = ?${range.replaceAll("{c}", "work_at")}`, employeeId, ...p,
  )!.s;
  const paid = get<{ s: number }>(
    `SELECT COALESCE(SUM(amount_kop),0) AS s FROM payments WHERE employee_id = ?${range.replaceAll("{c}", "paid_at")}`, employeeId, ...p,
  )!.s;
  return { accrued, paid, debt: accrued - paid };
}

export type KnownVehicle = { plate: string; brand: string; model: string; color: string | null; customer: string | null; phone: string | null };

/** Автомобили из прошлых заказов (последняя запись по номеру) — для автозаполнения при приёме */
export function knownVehicles(user: User, limit = 300): KnownVehicle[] {
  const sc = orderScope(user);
  return all<KnownVehicle>(
    `SELECT o.plate, o.brand, o.model, o.color, c.name AS customer, c.phone AS phone
       FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.org_id = ? AND ${sc.sql} AND o.id = (SELECT MAX(id) FROM orders x WHERE x.plate = o.plate AND x.org_id = o.org_id)
      ORDER BY o.id DESC LIMIT ?`,
    user.orgId, ...sc.params, limit,
  );
}
