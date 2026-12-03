import "server-only";
import { get, run, tx, isUniqueError } from "./db";
import { audit, canAccessDept, type User } from "./auth";
import { accrueShiftFixed } from "./payroll";
import { UserError } from "./orders";
import { rub } from "./format";

export function openShift(user: User, employeeId: number, bayId: number | null) {
  const emp = get<{ id: number; department_id: number; active: number; full_name: string }>(
    "SELECT id, department_id, active, full_name FROM employees WHERE id = ? AND org_id = ?", employeeId, user.orgId,
  );
  if (!emp || !emp.active || !canAccessDept(user, emp.department_id)) throw new UserError("Сотрудник недоступен.");
  if (user.role === "worker" && user.employeeId !== emp.id) throw new UserError("Вы можете открыть только свою смену.");
  if (bayId) {
    const bay = get<{ department_id: number; active: number }>("SELECT department_id, active FROM bays WHERE id = ?", bayId);
    if (!bay || bay.department_id !== emp.department_id || !bay.active) throw new UserError("Бокс недоступен.");
  }
  try {
    return tx(() => {
      const id = run(
        "INSERT INTO shifts (org_id, department_id, employee_id, bay_id, started_at) VALUES (?, ?, ?, ?, ?)",
        user.orgId, emp.department_id, emp.id, bayId, new Date().toISOString(),
      ).id;
      audit(user, "shift.open", "shift", id, emp.full_name, emp.department_id);
      return id;
    });
  } catch (e) {
    if (isUniqueError(e)) throw new UserError("У сотрудника уже есть открытая смена. Сначала закройте её.");
    throw e;
  }
}

export function closeShift(user: User, shiftId: number) {
  const s = get<{ id: number; department_id: number; employee_id: number; started_at: string; ended_at: string | null }>(
    "SELECT id, department_id, employee_id, started_at, ended_at FROM shifts WHERE id = ? AND org_id = ?", shiftId, user.orgId,
  );
  if (!s || !canAccessDept(user, s.department_id)) throw new UserError("Смена не найдена.");
  if (user.role === "worker" && user.employeeId !== s.employee_id) throw new UserError("Вы можете закрыть только свою смену.");
  if (s.ended_at) throw new UserError("Смена уже закрыта.");
  const active = get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM orders WHERE employee_id = ? AND status = 'in_progress'", s.employee_id,
  )!.c;
  if (active > 0) throw new UserError("У сотрудника есть заказы «В работе». Завершите или отмените их перед закрытием смены.");
  tx(() => {
    const now = new Date().toISOString();
    accrueShiftFixed({ orgId: user.orgId, shiftId: s.id, employeeId: s.employee_id, startedAt: s.started_at, endedAt: now, createdBy: user.id });
    const stat = get<{ c: number }>(
      "SELECT COUNT(*) AS c FROM orders WHERE employee_id = ? AND status = 'done' AND finished_at >= ? AND finished_at <= ?",
      s.employee_id, s.started_at, now,
    )!;
    const earned = get<{ t: number }>(
      "SELECT COALESCE(SUM(amount_kop),0) AS t FROM payroll_entries WHERE shift_id = ?", s.id,
    )!.t;
    run("UPDATE shifts SET ended_at = ?, orders_count = ?, earned_kop = ? WHERE id = ?", now, stat.c, earned, s.id);
    audit(user, "shift.close", "shift", s.id, `Заказов: ${stat.c}, начислено ${rub(earned)}`, s.department_id);
  });
}
