"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { get, run, tx, isUniqueError } from "@/lib/db";
import { actionUser, audit, canAccessDept, ForbiddenError, hashPassword, setSetting, type User } from "@/lib/auth";
import { UserError } from "@/lib/orders";
import { closeShift, openShift } from "@/lib/shifts";
import { isValidTimezone, parsePercent, parseRub, rub, percentLabel } from "@/lib/format";
import type { ActionState } from "@/components/action-form";

function fail(e: unknown): ActionState {
  if (e instanceof UserError || e instanceof ForbiddenError) return { error: e.message };
  if (isUniqueError(e)) return { error: "Такая запись уже существует." };
  console.error(e);
  return { error: "Внутренняя ошибка. Подробности в журнале сервера." };
}

const optId = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);

function op(roles: Array<"owner" | "admin" | "worker"> | undefined, fn: (u: User, fd: FormData) => void | Promise<void>, ok = "Сохранено") {
  return async (_: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      const user = await actionUser(roles);
      await fn(user, fd);
    } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e;
      return fail(e);
    }
    revalidatePath("/", "layout");
    return { ok };
  };
}

// ---------- смены ----------
export const openShiftAction = op(undefined, (u, fd) => {
  const emp = u.role === "worker" ? u.employeeId : optId(fd.get("employeeId"));
  if (!emp) throw new UserError("Выберите сотрудника.");
  openShift(u, emp, optId(fd.get("bayId")));
}, "Смена открыта");

export const closeShiftAction = op(undefined, (u, fd) => {
  const id = optId(fd.get("shiftId"));
  if (!id) throw new UserError("Смена не указана.");
  closeShift(u, id);
}, "Смена закрыта, начисления рассчитаны");

// ---------- услуги ----------
const serviceSchema = z.object({
  name: z.string().trim().min(2, "Укажите название").max(80),
  category: z.string().trim().min(1, "Укажите категорию").max(40),
  description: z.string().trim().max(300),
  norm: z.coerce.number().int("Норматив — целое число минут").min(1, "Норматив — от 1 минуты").max(1440),
});

export const saveServiceAction = op(["owner", "admin"], (u, fd) => {
  const p = serviceSchema.safeParse({ name: fd.get("name"), category: fd.get("category"), description: fd.get("description") ?? "", norm: fd.get("norm") });
  if (!p.success) throw new UserError(p.error.issues[0].message);
  const price = parseRub(String(fd.get("price") ?? ""));
  if (price === null) throw new UserError("Некорректная цена. Пример: 1500 или 1500,50");
  const id = optId(fd.get("id"));
  const active = fd.get("active") === "on" ? 1 : 0;
  if (id) {
    const r = run(
      "UPDATE services SET name=?, category=?, description=?, price_kop=?, norm_minutes=?, active=? WHERE id=? AND org_id=?",
      p.data.name, p.data.category, p.data.description || null, price, p.data.norm, active, id, u.orgId,
    );
    if (!r.changes) throw new UserError("Услуга не найдена.");
    audit(u, "service.update", "service", id, `${p.data.name}: ${rub(price)}`);
  } else {
    const nid = run(
      "INSERT INTO services (org_id, name, category, description, price_kop, norm_minutes, active) VALUES (?, ?, ?, ?, ?, ?, 1)",
      u.orgId, p.data.name, p.data.category, p.data.description || null, price, p.data.norm,
    ).id;
    audit(u, "service.create", "service", nid, `${p.data.name}: ${rub(price)}`);
  }
});

// ---------- сотрудники ----------
const employeeSchema = z.object({
  fullName: z.string().trim().min(2, "Укажите имя и фамилию").max(80),
  phone: z.string().trim().max(24).regex(/^[\d+()\-\s]*$/, "Телефон: только цифры, +, скобки и дефис"),
});

export async function createEmployeeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: number;
  try {
    const u = await actionUser(["owner", "admin"]);
    const p = employeeSchema.safeParse({ fullName: fd.get("fullName"), phone: fd.get("phone") ?? "" });
    if (!p.success) return { error: p.error.issues[0].message };
    const deptId = u.role === "admin" ? u.departmentId : optId(fd.get("departmentId"));
    if (!deptId || !canAccessDept(u, deptId)) return { error: "Выберите подразделение." };
    const login = String(fd.get("login") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    let role = String(fd.get("role") ?? "worker");
    if (!["worker", "admin"].includes(role)) role = "worker";
    if (u.role === "admin") role = "worker"; // администратор создаёт только мойщиков
    if (login || password) {
      if (!/^[a-z0-9._-]{3,32}$/.test(login)) return { error: "Логин: 3–32 символа, латиница, цифры, . _ -" };
      if (password.length < 10) return { error: "Пароль — не короче 10 символов." };
    }
    id = tx(() => {
      let profileId: number | null = null;
      if (login) {
        profileId = run(
          "INSERT INTO profiles (org_id, department_id, login, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?, ?)",
          u.orgId, deptId, login, hashPassword(password), p.data.fullName, role,
        ).id;
      }
      const eid = run(
        "INSERT INTO employees (org_id, department_id, profile_id, full_name, phone) VALUES (?, ?, ?, ?, ?)",
        u.orgId, deptId, profileId, p.data.fullName, p.data.phone || null,
      ).id;
      audit(u, "employee.create", "employee", eid, `${p.data.fullName}${login ? `, логин ${login}, роль ${role}` : ""}`, deptId);
      return eid;
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Такой логин уже занят." };
    return fail(e);
  }
  revalidatePath("/", "layout");
  redirect(`/employees/${id}`);
}

function loadEmployee(u: User, id: number | null) {
  const e = id ? get<{ id: number; department_id: number; profile_id: number | null; full_name: string }>(
    "SELECT id, department_id, profile_id, full_name FROM employees WHERE id = ? AND org_id = ?", id, u.orgId) : undefined;
  if (!e || !canAccessDept(u, e.department_id)) throw new UserError("Сотрудник не найден.");
  return e;
}

export const updateEmployeeAction = op(["owner", "admin"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("id")));
  const p = employeeSchema.safeParse({ fullName: fd.get("fullName"), phone: fd.get("phone") ?? "" });
  if (!p.success) throw new UserError(p.error.issues[0].message);
  const active = fd.get("active") === "on" ? 1 : 0;
  if (!active) {
    const open = get("SELECT 1 AS x FROM shifts WHERE employee_id = ? AND ended_at IS NULL", e.id);
    if (open) throw new UserError("Нельзя деактивировать сотрудника с открытой сменой.");
  }
  tx(() => {
    run("UPDATE employees SET full_name=?, phone=?, active=? WHERE id=?", p.data.fullName, p.data.phone || null, active, e.id);
    if (e.profile_id) run("UPDATE profiles SET full_name=?, active=? WHERE id=?", p.data.fullName, active, e.profile_id);
    if (!active && e.profile_id) run("DELETE FROM sessions WHERE profile_id = ?", e.profile_id);
    audit(u, "employee.update", "employee", e.id, `${p.data.fullName}, активен: ${active}`, e.department_id);
  });
});

export const resetPasswordAction = op(["owner", "admin"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("id")));
  if (!e.profile_id) throw new UserError("У сотрудника нет учётной записи.");
  const target = get<{ role: string }>("SELECT role FROM profiles WHERE id = ?", e.profile_id)!;
  if (u.role === "admin" && target.role !== "worker") throw new UserError("Недостаточно прав.");
  const password = String(fd.get("password") ?? "");
  if (password.length < 10) throw new UserError("Пароль — не короче 10 символов.");
  run("UPDATE profiles SET password_hash = ? WHERE id = ?", hashPassword(password), e.profile_id);
  run("DELETE FROM sessions WHERE profile_id = ?", e.profile_id);
  audit(u, "employee.password_reset", "employee", e.id, e.full_name, e.department_id);
}, "Пароль изменён, активные сессии сброшены");

// ---------- правила оплаты (только владелец) ----------
export const saveRuleAction = op(["owner"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("employeeId")));
  const serviceId = optId(fd.get("serviceId"));
  const fixed = serviceId ? 0 : parseRub(String(fd.get("fixed") || "0"));
  const bp = parsePercent(String(fd.get("percent") ?? ""));
  if (fixed === null) throw new UserError("Некорректная сумма за смену.");
  if (bp === null) throw new UserError("Процент — число от 0 до 100.");
  if (serviceId && !get("SELECT 1 AS x FROM services WHERE id = ? AND org_id = ?", serviceId, u.orgId)) throw new UserError("Услуга не найдена.");
  const now = new Date().toISOString();
  tx(() => {
    // старая версия закрывается, а не изменяется — уже созданные начисления хранят свою ставку
    run("UPDATE payroll_rules SET valid_to = ? WHERE employee_id = ? AND service_id IS ? AND valid_to IS NULL", now, e.id, serviceId);
    if (fixed > 0 || bp > 0 || !serviceId) {
      run(
        "INSERT INTO payroll_rules (org_id, employee_id, service_id, fixed_per_shift_kop, percent_bp, valid_from, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        u.orgId, e.id, serviceId, fixed, bp, now, u.id,
      );
    }
    audit(u, "payroll.rule", "employee", e.id, `${serviceId ? `услуга #${serviceId}: ` : ""}${rub(fixed)} за смену, ${percentLabel(bp)}`, e.department_id);
  });
}, "Правило сохранено. Действует для новых начислений");

// ---------- выплаты и корректировки (только владелец) ----------
export const createPaymentAction = op(["owner"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("employeeId")));
  const amount = parseRub(String(fd.get("amount") ?? ""));
  if (amount === null || amount <= 0) throw new UserError("Укажите сумму выплаты.");
  const note = String(fd.get("note") ?? "").trim();
  if (note.length < 3) throw new UserError("Укажите основание выплаты (например, «аванс за октябрь»).");
  const dateStr = String(fd.get("paidAt") ?? "");
  const paidAt = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(paidAt.getTime())) throw new UserError("Некорректная дата.");
  const id = run(
    "INSERT INTO payments (org_id, employee_id, amount_kop, paid_at, note, created_by) VALUES (?, ?, ?, ?, ?, ?)",
    u.orgId, e.id, amount, paidAt.toISOString(), note.slice(0, 200), u.id,
  ).id;
  audit(u, "payment.create", "payment", id, `${e.full_name}: ${rub(amount)} — ${note}`, e.department_id);
}, "Выплата записана");

export const createAdjustmentAction = op(["owner"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("employeeId")));
  const amount = parseRub(String(fd.get("amount") ?? ""));
  if (amount === null || amount <= 0) throw new UserError("Укажите сумму.");
  const sign = fd.get("sign") === "minus" ? -1 : 1;
  const note = String(fd.get("note") ?? "").trim();
  if (note.length < 3) throw new UserError("Укажите основание корректировки.");
  const id = run(
    "INSERT INTO payroll_entries (org_id, employee_id, kind, amount_kop, basis, work_at, created_by) VALUES (?, ?, 'adjustment', ?, ?, ?, ?)",
    u.orgId, e.id, sign * amount, `Корректировка: ${note.slice(0, 200)}`, new Date().toISOString(), u.id,
  ).id;
  audit(u, "payroll.adjustment", "payroll_entry", id, `${e.full_name}: ${sign < 0 ? "−" : "+"}${rub(amount)} — ${note}`, e.department_id);
}, "Корректировка записана");

// ---------- боксы, подразделения, настройки ----------
export const saveBayAction = op(["owner", "admin"], (u, fd) => {
  const name = String(fd.get("name") ?? "").trim();
  if (!name || name.length > 40) throw new UserError("Укажите название бокса (до 40 символов).");
  const id = optId(fd.get("id"));
  if (id) {
    const b = get<{ department_id: number }>("SELECT department_id FROM bays WHERE id = ? AND org_id = ?", id, u.orgId);
    if (!b || !canAccessDept(u, b.department_id)) throw new UserError("Бокс не найден.");
    const maintenance = fd.get("maintenance") === "on" ? 1 : 0;
    if (maintenance && get("SELECT 1 AS x FROM orders WHERE bay_id = ? AND status IN ('waiting','in_progress')", id)) {
      throw new UserError("В боксе есть активный заказ. Завершите его перед переводом на обслуживание.");
    }
    run("UPDATE bays SET name = ?, maintenance = ? WHERE id = ?", name, maintenance, id);
    audit(u, "bay.update", "bay", id, name, b.department_id);
  } else {
    const deptId = u.role === "admin" ? u.departmentId : optId(fd.get("departmentId"));
    if (!deptId || !canAccessDept(u, deptId)) throw new UserError("Выберите подразделение.");
    const nid = run("INSERT INTO bays (org_id, department_id, name) VALUES (?, ?, ?)", u.orgId, deptId, name).id;
    audit(u, "bay.create", "bay", nid, name, deptId);
  }
});

export const archiveBayAction = op(["owner", "admin"], (u, fd) => {
  const id = optId(fd.get("id"));
  const b = id ? get<{ department_id: number; name: string }>("SELECT department_id, name FROM bays WHERE id = ? AND org_id = ?", id, u.orgId) : undefined;
  if (!b || !canAccessDept(u, b.department_id)) throw new UserError("Бокс не найден.");
  if (get("SELECT 1 AS x FROM orders WHERE bay_id = ? AND status IN ('waiting','in_progress')", id)) throw new UserError("В боксе есть активный заказ.");
  run("UPDATE bays SET active = 0, name = name || ' (архив #' || id || ')' WHERE id = ?", id);
  audit(u, "bay.archive", "bay", id!, b.name, b.department_id);
}, "Бокс убран из списка");

export const saveDepartmentAction = op(["owner"], (u, fd) => {
  const name = String(fd.get("name") ?? "").trim();
  if (!name || name.length > 60) throw new UserError("Укажите название подразделения.");
  const id = run("INSERT INTO departments (org_id, name) VALUES (?, ?)", u.orgId, name).id;
  audit(u, "department.create", "department", id, name, id);
}, "Подразделение добавлено");

export const saveSettingsAction = op(["owner"], (u, fd) => {
  const tz = String(fd.get("timezone") ?? "").trim();
  if (!isValidTimezone(tz)) throw new UserError("Неизвестный часовой пояс. Пример: Europe/Moscow");
  setSetting(u.orgId, "timezone", tz);
  audit(u, "settings.update", "settings", undefined, `timezone=${tz}`);
});

/** «Выплачено»: одним нажатием закрывает всю задолженность сотрудника. Сумма сверяется с той, что видел пользователь. */
export const payOffAction = op(["owner"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("employeeId")));
  const expected = Number(fd.get("expected"));
  tx(() => {
    const accrued = get<{ s: number }>("SELECT COALESCE(SUM(amount_kop),0) AS s FROM payroll_entries WHERE employee_id = ?", e.id)!.s;
    const paid = get<{ s: number }>("SELECT COALESCE(SUM(amount_kop),0) AS s FROM payments WHERE employee_id = ?", e.id)!.s;
    const debt = accrued - paid;
    if (debt <= 0) throw new UserError("Задолженности нет: всё уже выплачено.");
    if (Number.isFinite(expected) && expected !== debt) throw new UserError(`Сумма изменилась (теперь ${rub(debt)}). Обновите страницу и проверьте.`);
    const id = run(
      "INSERT INTO payments (org_id, employee_id, amount_kop, paid_at, note, created_by) VALUES (?, ?, ?, ?, ?, ?)",
      u.orgId, e.id, debt, new Date().toISOString(), "Выплата всей задолженности", u.id,
    ).id;
    audit(u, "payment.payoff", "payment", id, `${e.full_name}: ${rub(debt)}`, e.department_id);
  });
}, "Выплата записана");

// ---------- клиенты: исправление и объединение дублей ----------
export const updateCustomerAction = op(["owner", "admin"], (u, fd) => {
  const id = optId(fd.get("id"));
  const name = String(fd.get("name") ?? "").trim();
  const phone = String(fd.get("phone") ?? "").trim();
  if (name.length < 2) throw new UserError("Укажите имя клиента.");
  if (!/^[\d+()\-\s]*$/.test(phone)) throw new UserError("Телефон: только цифры, +, скобки и дефис.");
  const r = run("UPDATE customers SET name = ?, phone = ? WHERE id = ? AND org_id = ?", name, phone || null, id ?? -1, u.orgId);
  if (!r.changes) throw new UserError("Клиент не найден.");
  audit(u, "customer.update", "customer", id!, `${name} ${phone}`);
}, "Клиент сохранён");

/** Объединение: все заказы дубля переходят к основному клиенту, дубль удаляется. Только владелец (затрагивает все подразделения). */
export const mergeCustomersAction = op(["owner"], (u, fd) => {
  const keep = optId(fd.get("keepId"));
  const dup = optId(fd.get("duplicateId"));
  if (!keep || !dup || keep === dup) throw new UserError("Выберите клиента для объединения.");
  const a = get<{ name: string }>("SELECT name FROM customers WHERE id = ? AND org_id = ?", keep, u.orgId);
  const b = get<{ name: string; phone: string | null }>("SELECT name, phone FROM customers WHERE id = ? AND org_id = ?", dup, u.orgId);
  if (!a || !b) throw new UserError("Клиент не найден.");
  tx(() => {
    const moved = run("UPDATE orders SET customer_id = ? WHERE customer_id = ?", keep, dup).changes;
    run("UPDATE customers SET phone = COALESCE(NULLIF(phone, ''), ?) WHERE id = ?", b.phone, keep);
    run("DELETE FROM customers WHERE id = ?", dup);
    audit(u, "customer.merge", "customer", keep, `«${b.name}» объединён с «${a.name}», заказов перенесено: ${moved}`);
  });
}, "Клиенты объединены");

// ---------- расходы (только владелец) ----------

export const createExpenseAction = op(["owner"], (u, fd) => {
  const amount = parseRub(String(fd.get("amount") ?? ""));
  if (amount === null || amount <= 0) throw new UserError("Укажите сумму расхода.");
  const category = String(fd.get("category") ?? "").trim();
  if (!category || category.length > 40) throw new UserError("Выберите категорию.");
  const raw = String(fd.get("spentAt") ?? "");
  const when = raw ? new Date(raw + "T12:00:00") : new Date();
  if (Number.isNaN(when.getTime())) throw new UserError("Некорректная дата.");
  const dept = optId(fd.get("departmentId"));
  if (dept && !get("SELECT 1 AS x FROM departments WHERE id = ? AND org_id = ?", dept, u.orgId)) throw new UserError("Подразделение не найдено.");
  const note = String(fd.get("note") ?? "").trim().slice(0, 200) || null;
  const id = run("INSERT INTO expenses (org_id, department_id, category, amount_kop, spent_at, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
    u.orgId, dept, category, amount, when.toISOString(), note, u.id).id;
  audit(u, "expense.create", "expense", id, `${category}: ${rub(amount)}${note ? " — " + note : ""}`, dept);
}, "Расход записан");

export const deleteExpenseAction = op(["owner"], (u, fd) => {
  const id = optId(fd.get("id"));
  const e = id ? get<{ category: string; amount_kop: number }>("SELECT category, amount_kop FROM expenses WHERE id = ? AND org_id = ?", id, u.orgId) : undefined;
  if (!e) throw new UserError("Расход не найден.");
  run("DELETE FROM expenses WHERE id = ?", id!);
  audit(u, "expense.delete", "expense", id!, `${e.category}: ${rub(e.amount_kop)}`);
}, "Расход удалён");

// ---------- удаление и возврат сотрудника ----------
/**
 * «Убрать сотрудника»: если у него нет никакой истории, карточка удаляется целиком;
 * иначе сотрудник скрывается (неактивен, вход закрыт), а заказы, смены и начисления остаются в учёте.
 */
export async function removeEmployeeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let message = "";
  try {
    const u = await actionUser(["owner", "admin"]);
    const e = loadEmployee(u, optId(fd.get("id")));
    if (e.profile_id === u.id) throw new UserError("Нельзя убрать самого себя.");
    const target = e.profile_id ? get<{ role: string }>("SELECT role FROM profiles WHERE id = ?", e.profile_id) : undefined;
    if (u.role === "admin" && target && target.role !== "worker") throw new UserError("Администратора может убрать только владелец.");
    if (get("SELECT 1 AS x FROM shifts WHERE employee_id = ? AND ended_at IS NULL", e.id)) throw new UserError("У сотрудника открыта смена. Сначала закройте её.");
    if (get("SELECT 1 AS x FROM orders WHERE employee_id = ? AND status IN ('waiting','in_progress')", e.id)) throw new UserError("За сотрудником есть активные заказы. Переназначьте или завершите их.");
    const debt = (get<{ s: number }>("SELECT COALESCE(SUM(amount_kop),0) AS s FROM payroll_entries WHERE employee_id = ?", e.id)!.s)
      - (get<{ s: number }>("SELECT COALESCE(SUM(amount_kop),0) AS s FROM payments WHERE employee_id = ?", e.id)!.s);
    const hasHistory = !!(
      get("SELECT 1 AS x FROM orders WHERE employee_id = ?", e.id) || get("SELECT 1 AS x FROM shifts WHERE employee_id = ?", e.id) ||
      get("SELECT 1 AS x FROM payroll_entries WHERE employee_id = ?", e.id) || get("SELECT 1 AS x FROM payments WHERE employee_id = ?", e.id)
    );
    tx(() => {
      if (!hasHistory) {
        run("DELETE FROM payroll_rules WHERE employee_id = ?", e.id);
        run("DELETE FROM employees WHERE id = ?", e.id);
        if (e.profile_id) {
          run("DELETE FROM sessions WHERE profile_id = ?", e.profile_id);
          run("DELETE FROM profiles WHERE id = ?", e.profile_id);
        }
        message = "Сотрудник удалён";
      } else {
        run("UPDATE employees SET active = 0 WHERE id = ?", e.id);
        if (e.profile_id) {
          run("UPDATE profiles SET active = 0 WHERE id = ?", e.profile_id);
          run("DELETE FROM sessions WHERE profile_id = ?", e.profile_id);
        }
        message = debt > 0 ? `Сотрудник убран из списков. Не забудьте выплатить задолженность ${rub(debt)}` : "Сотрудник убран из списков, история сохранена";
      }
      audit(u, hasHistory ? "employee.deactivate" : "employee.delete", "employee", e.id, e.full_name, e.department_id);
    });
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return fail(e);
  }
  revalidatePath("/", "layout");
  redirect(`/employees?done=${encodeURIComponent(message)}`);
}

export const restoreEmployeeAction = op(["owner", "admin"], (u, fd) => {
  const e = loadEmployee(u, optId(fd.get("id")));
  tx(() => {
    run("UPDATE employees SET active = 1 WHERE id = ?", e.id);
    if (e.profile_id) run("UPDATE profiles SET active = 1 WHERE id = ?", e.profile_id);
    audit(u, "employee.restore", "employee", e.id, e.full_name, e.department_id);
  });
}, "Сотрудник возвращён");
