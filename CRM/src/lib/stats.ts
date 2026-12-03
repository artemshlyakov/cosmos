import "server-only";
import { all, get } from "./db";
import type { User } from "./auth";
import { orderScope, empScope } from "./queries";
import { addDays, dayStartUtc, localDate } from "./format";

export type StatsFilter = { from: string; to: string; employeeId?: number; departmentId?: number; serviceId?: number };

function hourIn(iso: string, tz: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
}

/** Сводка за период для таблицы сравнения (даты YYYY-MM-DD включительно) */
export function periodSummary(user: User, tz: string, from: string, to: string) {
  const fromTs = dayStartUtc(from, tz);
  const toTs = dayStartUtc(addDays(to, 1), tz);
  const sc = orderScope(user);
  const done = get<{ c: number; s: number }>(
    `SELECT COUNT(*) AS c, COALESCE(SUM(o.total_kop),0) AS s FROM orders o
      WHERE ${sc.sql} AND o.org_id = ? AND o.status = 'done' AND o.finished_at >= ? AND o.finished_at < ?`,
    ...sc.params, user.orgId, fromTs, toTs,
  )!;
  const cancelled = get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM orders o WHERE ${sc.sql} AND o.org_id = ? AND o.status = 'cancelled' AND o.finished_at >= ? AND o.finished_at < ?`,
    ...sc.params, user.orgId, fromTs, toTs,
  )!.c;
  const es = empScope(user, "e");
  const accrued = get<{ s: number }>(
    `SELECT COALESCE(SUM(p.amount_kop),0) AS s FROM payroll_entries p JOIN employees e ON e.id = p.employee_id
      WHERE ${es.sql} AND p.org_id = ? AND p.work_at >= ? AND p.work_at < ?`,
    ...es.params, user.orgId, fromTs, toTs,
  )!.s;
  const paid = get<{ s: number }>(
    `SELECT COALESCE(SUM(p.amount_kop),0) AS s FROM payments p JOIN employees e ON e.id = p.employee_id
      WHERE ${es.sql} AND p.org_id = ? AND p.paid_at >= ? AND p.paid_at < ?`,
    ...es.params, user.orgId, fromTs, toTs,
  )!.s;
  // расходы видит и учитывает только владелец
  const expenses = user.role === "owner"
    ? get<{ s: number }>("SELECT COALESCE(SUM(amount_kop),0) AS s FROM expenses WHERE org_id = ? AND spent_at >= ? AND spent_at < ?", user.orgId, fromTs, toTs)!.s
    : null;
  return { orders: done.c, revenue: done.s, avg: done.c ? Math.round(done.s / done.c) : 0, cancelled, accrued, paid, expenses,
    profit: expenses === null ? null : done.s - accrued - expenses };
}

/** Фиксированные периоды для сравнения: сегодня, вчера, неделя, 30 дней, месяц, прошлый месяц, год, всё время */
export function comparisonTable(user: User, tz: string) {
  const today = localDate(new Date(), tz);
  const monthStart = today.slice(0, 8) + "01";
  const prevMonthEnd = addDays(monthStart, -1);
  const prevMonthStart = prevMonthEnd.slice(0, 8) + "01";
  const rows: { key: string; label: string; from: string; to: string }[] = [
    { key: "today", label: "Сегодня", from: today, to: today },
    { key: "yesterday", label: "Вчера", from: addDays(today, -1), to: addDays(today, -1) },
    { key: "week", label: "7 дней", from: addDays(today, -6), to: today },
    { key: "d30", label: "30 дней", from: addDays(today, -29), to: today },
    { key: "month", label: "Этот месяц", from: monthStart, to: today },
    { key: "prevmonth", label: "Прошлый месяц", from: prevMonthStart, to: prevMonthEnd },
    { key: "year", label: "Этот год", from: today.slice(0, 4) + "-01-01", to: today },
    { key: "all", label: "Всё время", from: "2000-01-01", to: today },
  ];
  return rows.map((r) => ({ ...r, ...periodSummary(user, tz, r.from, r.to) }));
}

/** Подробная статистика по завершённым заказам за период [from; to] включительно (часовой пояс организации) */
export function computeStats(user: User, tz: string, f: StatsFilter) {
  const fromTs = dayStartUtc(f.from, tz);
  const toTs = dayStartUtc(addDays(f.to, 1), tz);
  const sc = orderScope(user);
  const where = [sc.sql, "o.org_id = ?", "o.status = 'done'", "o.finished_at >= ?", "o.finished_at < ?"];
  const params: (string | number)[] = [...sc.params, user.orgId, fromTs, toTs];
  if (f.employeeId) { where.push("o.employee_id = ?"); params.push(f.employeeId); }
  if (f.departmentId && user.role === "owner") { where.push("o.department_id = ?"); params.push(f.departmentId); }
  if (f.serviceId) { where.push("EXISTS (SELECT 1 FROM order_items x WHERE x.order_id = o.id AND x.service_id = ?)"); params.push(f.serviceId); }

  const itemFilter = f.serviceId ? " AND i.service_id = ?" : "";
  const itemParams = f.serviceId ? [f.serviceId] : [];

  const items = all<{ order_id: number; name: string; category: string; qty: number; sum: number; finished_at: string; employee_id: number | null }>(
    `SELECT i.order_id, i.name, COALESCE(s.category, 'Другое') AS category, i.qty, i.price_kop * i.qty AS sum, o.finished_at, o.employee_id
       FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN services s ON s.id = i.service_id
      WHERE ${where.join(" AND ")}${itemFilter}`,
    ...params, ...itemParams,
  );
  const orders = all<{ id: number; employee_id: number | null; bay_id: number | null; customer_id: number | null; started_at: string | null; finished_at: string; norm: number }>(
    `SELECT o.id, o.employee_id, o.bay_id, o.customer_id, o.started_at, o.finished_at,
            (SELECT COALESCE(SUM(norm_minutes * qty),0) FROM order_items WHERE order_id = o.id) AS norm
       FROM orders o WHERE ${where.join(" AND ")}`, ...params,
  );

  const revenue = items.reduce((s, i) => s + i.sum, 0);
  const count = orders.length;

  // динамика по дням
  const days = new Map<string, { revenue: number; orders: Set<number> }>();
  for (let d = f.from, n = 0; d <= f.to && n < 800; d = addDays(d, 1), n++) days.set(d, { revenue: 0, orders: new Set() });
  for (const i of items) {
    const e = days.get(localDate(i.finished_at, tz));
    if (e) { e.revenue += i.sum; e.orders.add(i.order_id); }
  }
  const series = [...days].map(([date, v]) => ({ date, revenue: v.revenue / 100, orders: v.orders.size }));

  // по дням недели и по часам (когда мойка загружена сильнее всего)
  const WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const wd = WD.map((name) => ({ name, value: 0, revenue: 0 }));
  const hours = Array.from({ length: 24 }, (_, h) => ({ name: `${String(h).padStart(2, "0")}:00`, value: 0 }));
  const orderRevenue = new Map<number, number>();
  for (const i of items) orderRevenue.set(i.order_id, (orderRevenue.get(i.order_id) ?? 0) + i.sum);
  for (const o of orders) {
    const dow = (new Date(`${localDate(o.finished_at, tz)}T00:00:00Z`).getUTCDay() + 6) % 7;
    wd[dow].value += 1;
    wd[dow].revenue += orderRevenue.get(o.id) ?? 0;
    hours[hourIn(o.finished_at, tz)].value += 1;
  }

  // услуги и категории
  const svc = new Map<string, { qty: number; revenue: number }>();
  const cat = new Map<string, { qty: number; revenue: number }>();
  for (const i of items) {
    const a = svc.get(i.name) ?? { qty: 0, revenue: 0 }; a.qty += i.qty; a.revenue += i.sum; svc.set(i.name, a);
    const c = cat.get(i.category) ?? { qty: 0, revenue: 0 }; c.qty += i.qty; c.revenue += i.sum; cat.set(i.category, c);
  }
  const services = [...svc].map(([name, v]) => ({ name, ...v, share: revenue ? v.revenue / revenue : 0 })).sort((a, b) => b.revenue - a.revenue);
  const categories = [...cat].map(([name, v]) => ({ name, ...v, share: revenue ? v.revenue / revenue : 0 })).sort((a, b) => b.revenue - a.revenue);
  const popular = [...svc].map(([name, v]) => ({ name, value: v.qty })).sort((a, b) => b.value - a.value).slice(0, 8);

  // боксы
  const bayNames = new Map(all<{ id: number; name: string }>("SELECT id, name FROM bays WHERE org_id = ?", user.orgId).map((b) => [b.id, b.name]));
  const bayAgg = new Map<number, { orders: number; minutes: number }>();
  for (const o of orders) {
    if (!o.bay_id) continue;
    const a = bayAgg.get(o.bay_id) ?? { orders: 0, minutes: 0 };
    a.orders += 1;
    if (o.started_at) a.minutes += (new Date(o.finished_at).getTime() - new Date(o.started_at).getTime()) / 60000;
    bayAgg.set(o.bay_id, a);
  }
  const bayTable = [...bayAgg].map(([id, a]) => ({ name: bayNames.get(id) ?? `#${id}`, orders: a.orders, hours: Math.round((a.minutes / 60) * 10) / 10 })).sort((a, b) => b.hours - a.hours);
  const bayLoad = bayTable.map((b) => ({ name: b.name, value: b.hours }));

  // средняя длительность и соблюдение норматива
  const timed = orders.filter((o) => o.started_at);
  const spent = timed.map((o) => (new Date(o.finished_at).getTime() - new Date(o.started_at!).getTime()) / 60000);
  const avgMinutes = spent.length ? spent.reduce((a, b) => a + b, 0) / spent.length : 0;
  const withinNorm = timed.filter((o, i) => spent[i] <= o.norm).length;

  // сотрудники
  const es = empScope(user, "e");
  const emps = all<{ id: number; full_name: string }>(`SELECT e.id, e.full_name FROM employees e WHERE e.org_id = ? AND ${es.sql} ORDER BY e.full_name COLLATE NOCASE`, user.orgId, ...es.params);
  const accrued = new Map(all<{ employee_id: number; s: number }>(
    "SELECT employee_id, SUM(amount_kop) AS s FROM payroll_entries WHERE org_id = ? AND work_at >= ? AND work_at < ? GROUP BY employee_id", user.orgId, fromTs, toTs,
  ).map((r) => [r.employee_id, r.s]));
  const paid = new Map(all<{ employee_id: number; s: number }>(
    "SELECT employee_id, SUM(amount_kop) AS s FROM payments WHERE org_id = ? AND paid_at >= ? AND paid_at < ? GROUP BY employee_id", user.orgId, fromTs, toTs,
  ).map((r) => [r.employee_id, r.s]));
  const shiftRows = all<{ employee_id: number; c: number; minutes: number }>(
    `SELECT employee_id, COUNT(*) AS c, SUM((julianday(ended_at) - julianday(started_at)) * 1440) AS minutes
       FROM shifts WHERE org_id = ? AND ended_at IS NOT NULL AND started_at >= ? AND started_at < ? GROUP BY employee_id`, user.orgId, fromTs, toTs);
  const shifts = new Map(shiftRows.map((r) => [r.employee_id, r]));
  const byEmp = emps.map((e) => {
    const its = items.filter((i) => i.employee_id === e.id);
    const n = new Set(its.map((i) => i.order_id)).size;
    const rev = its.reduce((s, i) => s + i.sum, 0);
    const sh = shifts.get(e.id);
    return {
      id: e.id, name: e.full_name, orders: n, revenue: rev, avg: n ? Math.round(rev / n) : 0,
      shifts: sh?.c ?? 0, hours: sh ? Math.round((sh.minutes / 60) * 10) / 10 : 0,
      accrued: accrued.get(e.id) ?? 0, paid: paid.get(e.id) ?? 0,
    };
  }).filter((e) => e.orders || e.accrued || e.paid || e.shifts).sort((a, b) => b.revenue - a.revenue);

  // клиенты: сколько уникальных и сколько вернувшихся (у кого заказов за всё время больше одного)
  const custIds = [...new Set(orders.map((o) => o.customer_id).filter((x): x is number => !!x))];
  let returning = 0;
  if (custIds.length) {
    returning = get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM (SELECT customer_id FROM orders WHERE customer_id IN (${custIds.map(() => "?").join(",")}) AND status = 'done' GROUP BY customer_id HAVING COUNT(*) > 1)`,
      ...custIds,
    )!.c;
  }

  // сравнение с предыдущим периодом такой же длины
  const len = Math.round((new Date(`${f.to}T00:00:00Z`).getTime() - new Date(`${f.from}T00:00:00Z`).getTime()) / 86400000) + 1;
  const prev = periodSummary(user, tz, addDays(f.from, -len), addDays(f.from, -1));
  const unfiltered = !f.employeeId && !f.serviceId && !f.departmentId;
  const cur = periodSummary(user, tz, f.from, f.to);

  // прибыль считается только по всей мойке (без фильтров по сотруднику и услуге)
  let expenses: number | null = null;
  let expByCat: { name: string; value: number }[] = [];
  if (user.role === "owner" && !f.employeeId && !f.serviceId) {
    const dep = f.departmentId ? " AND department_id = ?" : "";
    const ep = f.departmentId ? [f.departmentId] : [];
    expByCat = all<{ name: string; value: number }>(
      `SELECT category AS name, SUM(amount_kop) AS value FROM expenses WHERE org_id = ? AND spent_at >= ? AND spent_at < ?${dep} GROUP BY category ORDER BY value DESC`,
      user.orgId, fromTs, toTs, ...ep);
    expenses = expByCat.reduce((s, e) => s + e.value, 0);
  }
  const totalAccrued = byEmp.reduce((s, e) => s + e.accrued, 0);
  const totalPaid = byEmp.reduce((s, e) => s + e.paid, 0);
  const cancelled = cur.cancelled;

  return {
    revenue, count, avg: count ? Math.round(revenue / count) : 0, series, popular, bayLoad, bayTable, byEmp,
    totalAccrued, totalPaid, weekdays: wd, hours, services, categories, avgMinutes, withinNorm, timedCount: timed.length,
    customers: custIds.length, returning, cancelled, days: len, expenses, expByCat,
    profit: expenses === null ? null : revenue - totalAccrued - expenses,
    prev: unfiltered ? { revenue: prev.revenue, orders: prev.orders, avg: prev.avg } : null,
  };
}
