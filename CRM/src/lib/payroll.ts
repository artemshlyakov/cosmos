import "server-only";
import { all, get, run } from "./db";
import { applyBp, rub, percentLabel } from "./format";

export type Rule = { id: number; fixed_per_shift_kop: number; percent_bp: number };

/** Правило, действовавшее на момент `at`. service_id = null — базовое правило сотрудника. */
export function ruleAt(employeeId: number, serviceId: number | null, at: string): Rule | undefined {
  return get<Rule>(
    `SELECT id, fixed_per_shift_kop, percent_bp FROM payroll_rules
      WHERE employee_id = ? AND service_id IS ? AND valid_from <= ? AND (valid_to IS NULL OR valid_to > ?)
      ORDER BY valid_from DESC, id DESC LIMIT 1`,
    employeeId, serviceId, at, at,
  );
}

/**
 * Начисление за завершённый заказ. Ставка берётся на момент завершения (правило по услуге,
 * иначе базовое правило сотрудника) и сохраняется в записи — последующая смена ставок её не меняет.
 * ТРЕБУЕТ УТВЕРЖДЕНИЯ ВЛАДЕЛЬЦА: сейчас вся сумма процента начисляется одному исполнителю заказа.
 */
export function accrueOrder(opts: {
  orgId: number; orderId: number; orderNumber: number; employeeId: number; at: string; createdBy: number;
}) {
  const items = all<{ service_id: number | null; name: string; price_kop: number; qty: number }>(
    "SELECT service_id, name, price_kop, qty FROM order_items WHERE order_id = ?", opts.orderId,
  );
  const base = ruleAt(opts.employeeId, null, opts.at);
  let total = 0;
  const lines: string[] = [];
  const rates = new Set<number>();
  for (const it of items) {
    const specific = it.service_id ? ruleAt(opts.employeeId, it.service_id, opts.at) : undefined;
    const bp = specific?.percent_bp ?? base?.percent_bp ?? 0;
    if (bp === 0) continue;
    const sum = it.price_kop * it.qty;
    const amount = applyBp(sum, bp);
    total += amount;
    rates.add(bp);
    lines.push(`${it.name}: ${rub(sum)} × ${percentLabel(bp)} = ${rub(amount)}`);
  }
  if (total === 0) return 0;
  const shift = get<{ id: number }>("SELECT id FROM shifts WHERE employee_id = ? AND ended_at IS NULL", opts.employeeId);
  run(
    `INSERT INTO payroll_entries (org_id, employee_id, shift_id, order_id, kind, amount_kop, basis, rate_bp, work_at, created_by)
     VALUES (?, ?, ?, ?, 'percent', ?, ?, ?, ?, ?)`,
    opts.orgId, opts.employeeId, shift?.id ?? null, opts.orderId, total,
    `Заказ №${opts.orderNumber}. ${lines.join("; ")}`,
    rates.size === 1 ? [...rates][0] : null, opts.at, opts.createdBy,
  );
  return total;
}

/** Фиксированная часть за смену (схемы «фикс» и «комбинированная») — при закрытии смены. */
export function accrueShiftFixed(opts: {
  orgId: number; shiftId: number; employeeId: number; startedAt: string; endedAt: string; createdBy: number;
}) {
  const rule = ruleAt(opts.employeeId, null, opts.startedAt);
  if (!rule || rule.fixed_per_shift_kop <= 0) return 0;
  run(
    `INSERT INTO payroll_entries (org_id, employee_id, shift_id, kind, amount_kop, basis, work_at, created_by)
     VALUES (?, ?, ?, 'shift_fixed', ?, ?, ?, ?)`,
    opts.orgId, opts.employeeId, opts.shiftId, rule.fixed_per_shift_kop,
    `Фиксированная ставка за смену №${opts.shiftId}: ${rub(rule.fixed_per_shift_kop)}`,
    opts.endedAt, opts.createdBy,
  );
  return rule.fixed_per_shift_kop;
}

export function schemeLabel(fixedKop: number, percentBp: number): string {
  if (fixedKop > 0 && percentBp > 0) return `${rub(fixedKop)} за смену + ${percentLabel(percentBp)}`;
  if (fixedKop > 0) return `${rub(fixedKop)} за смену`;
  if (percentBp > 0) return `${percentLabel(percentBp)} от услуг`;
  return "Не задана";
}
