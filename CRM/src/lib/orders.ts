import "server-only";
import { all, get, run, tx, isUniqueError } from "./db";
import { audit, canAccessDept, type User } from "./auth";
import { accrueOrder } from "./payroll";
import { normalizePlate, rub, ORDER_STATUS_LABEL } from "./format";

export class UserError extends Error {}

export type OrderRow = {
  id: number; org_id: number; department_id: number; number: number; plate: string; brand: string; model: string;
  color: string | null; customer_id: number | null; bay_id: number | null; employee_id: number | null;
  status: "waiting" | "in_progress" | "done" | "cancelled"; received_at: string; started_at: string | null;
  finished_at: string | null; total_kop: number; comment: string | null;
};

export function event(orderId: number, user: User, kind: string, detail?: string) {
  run(
    "INSERT INTO order_events (order_id, profile_id, kind, detail, created_at) VALUES (?, ?, ?, ?, ?)",
    orderId, user.id, kind, detail ?? null, new Date().toISOString(),
  );
}

/** Загружает заказ и проверяет доступ: подразделение для админа, назначение для мойщика. */
export function loadOrderFor(user: User, orderId: number): OrderRow {
  const o = get<OrderRow>("SELECT * FROM orders WHERE id = ? AND org_id = ?", orderId, user.orgId);
  if (!o || !canAccessDept(user, o.department_id)) throw new UserError("Заказ не найден.");
  if (user.role === "worker" && o.employee_id !== user.employeeId) throw new UserError("Это не ваш заказ.");
  return o;
}

export function assertBayUsable(bayId: number, departmentId: number, exceptOrderId?: number) {
  const bay = get<{ id: number; department_id: number; maintenance: number; active: number; name: string }>(
    "SELECT id, department_id, maintenance, active, name FROM bays WHERE id = ?", bayId,
  );
  if (!bay || bay.department_id !== departmentId || !bay.active) throw new UserError("Бокс не найден в этом подразделении.");
  if (bay.maintenance) throw new UserError(`«${bay.name}» на обслуживании.`);
  const busy = get<{ id: number; plate: string }>(
    "SELECT id, plate FROM orders WHERE bay_id = ? AND status IN ('waiting','in_progress') AND id IS NOT ?", bayId, exceptOrderId ?? null,
  );
  if (busy) throw new UserError(`«${bay.name}» уже занят: ${busy.plate}.`);
}

export function assertEmployeeUsable(employeeId: number, departmentId: number) {
  const e = get<{ department_id: number; active: number }>("SELECT department_id, active FROM employees WHERE id = ?", employeeId);
  if (!e || e.department_id !== departmentId || !e.active) throw new UserError("Сотрудник недоступен в этом подразделении.");
}

export function activeOrdersForPlate(orgId: number, plate: string) {
  return all<{ id: number; number: number; status: string }>(
    "SELECT id, number, status FROM orders WHERE org_id = ? AND plate = ? AND status IN ('waiting','in_progress')", orgId, plate,
  );
}

export type NewOrderInput = {
  departmentId: number; plate: string; brand: string; model: string; color: string | null;
  customerName: string; phone: string | null; serviceIds: number[]; bayId: number | null; employeeId: number | null;
  receivedAt: string; comment: string | null; allowDuplicate: boolean;
};

export function createOrder(user: User, input: NewOrderInput): number {
  if (!canAccessDept(user, input.departmentId)) throw new UserError("Нет доступа к подразделению.");
  const plate = normalizePlate(input.plate);
  const dup = activeOrdersForPlate(user.orgId, plate);
  if (dup.length && !input.allowDuplicate) {
    throw new UserError(`DUPLICATE:Для номера ${plate} уже есть активный заказ №${dup[0].number} (${ORDER_STATUS_LABEL[dup[0].status as keyof typeof ORDER_STATUS_LABEL]}). Подтвердите, если это новый заказ.`);
  }
  if (input.serviceIds.length === 0) throw new UserError("Выберите хотя бы одну услугу.");
  const services = all<{ id: number; name: string; price_kop: number; norm_minutes: number }>(
    `SELECT id, name, price_kop, norm_minutes FROM services WHERE org_id = ? AND active = 1 AND id IN (${input.serviceIds.map(() => "?").join(",")})`,
    user.orgId, ...input.serviceIds,
  );
  if (services.length !== new Set(input.serviceIds).size) throw new UserError("Одна из услуг недоступна.");

  let employeeId = input.employeeId;
  if (user.role === "worker") employeeId = user.employeeId; // мойщик принимает на себя
  try {
    return tx(() => {
      if (input.bayId) assertBayUsable(input.bayId, input.departmentId);
      if (employeeId) assertEmployeeUsable(employeeId, input.departmentId);
      let customerId: number | null = null;
      if (input.customerName) {
        const existing = input.phone
          ? get<{ id: number }>("SELECT id FROM customers WHERE org_id = ? AND phone = ? AND name = ?", user.orgId, input.phone, input.customerName)
          : undefined;
        customerId = existing?.id ?? run(
          "INSERT INTO customers (org_id, name, phone) VALUES (?, ?, ?)", user.orgId, input.customerName, input.phone,
        ).id;
      }
      const number = (get<{ n: number }>("SELECT COALESCE(MAX(number),0)+1 AS n FROM orders WHERE org_id = ?", user.orgId)!).n;
      const total = services.reduce((s, x) => s + x.price_kop, 0);
      const id = run(
        `INSERT INTO orders (org_id, department_id, number, plate, brand, model, color, customer_id, bay_id, employee_id,
                             status, received_at, total_kop, comment, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?)`,
        user.orgId, input.departmentId, number, plate, input.brand, input.model, input.color, customerId,
        input.bayId, employeeId, input.receivedAt, total, input.comment, user.id,
      ).id;
      for (const s of services) {
        run("INSERT INTO order_items (order_id, service_id, name, price_kop, qty, norm_minutes) VALUES (?, ?, ?, ?, 1, ?)",
          id, s.id, s.name, s.price_kop, s.norm_minutes);
      }
      event(id, user, "created", `Принят автомобиль ${plate}, услуг: ${services.length}, сумма ${rub(total)}`);
      audit(user, "order.create", "order", id, `№${number} ${plate}`, input.departmentId);
      return id;
    });
  } catch (e) {
    if (isUniqueError(e)) throw new UserError("Этот бокс только что заняли. Выберите другой.");
    throw e;
  }
}

export function startOrder(user: User, orderId: number, bayId?: number | null) {
  const o = loadOrderFor(user, orderId);
  if (o.status !== "waiting") throw new UserError("Начать можно только ожидающий заказ.");
  const bay = bayId ?? o.bay_id;
  if (!bay) throw new UserError("Назначьте бокс, чтобы начать работу.");
  if (!o.employee_id) throw new UserError("Назначьте ответственного сотрудника.");
  const shift = get("SELECT 1 AS x FROM shifts WHERE employee_id = ? AND ended_at IS NULL", o.employee_id);
  if (!shift) throw new UserError("У ответственного сотрудника нет открытой смены. Откройте смену в разделе «Смены».");
  try {
    tx(() => {
      if (bay !== o.bay_id) assertBayUsable(bay, o.department_id, o.id);
      run("UPDATE orders SET status='in_progress', started_at=?, bay_id=? WHERE id=?", new Date().toISOString(), bay, o.id);
      event(o.id, user, "started", "Работа начата");
      audit(user, "order.start", "order", o.id, `№${o.number}`, o.department_id);
    });
  } catch (e) {
    if (isUniqueError(e)) throw new UserError("Этот бокс только что заняли.");
    throw e;
  }
}

export function completeOrder(user: User, orderId: number) {
  const o = loadOrderFor(user, orderId);
  if (o.status !== "in_progress") throw new UserError("Завершить можно только заказ «В работе».");
  if (!o.employee_id) throw new UserError("Не назначен исполнитель.");
  tx(() => {
    const now = new Date().toISOString();
    const total = get<{ t: number }>("SELECT COALESCE(SUM(price_kop*qty),0) AS t FROM order_items WHERE order_id = ?", o.id)!.t;
    run("UPDATE orders SET status='done', finished_at=?, total_kop=? WHERE id=?", now, total, o.id);
    const accrued = accrueOrder({ orgId: o.org_id, orderId: o.id, orderNumber: o.number, employeeId: o.employee_id!, at: now, createdBy: user.id });
    event(o.id, user, "done", `Завершён. Итог ${rub(total)}, начислено исполнителю ${rub(accrued)}`);
    audit(user, "order.complete", "order", o.id, `№${o.number} ${rub(total)}`, o.department_id);
  });
}

export function cancelOrder(user: User, orderId: number, reason: string) {
  const o = loadOrderFor(user, orderId);
  if (o.status === "done" || o.status === "cancelled") throw new UserError("Заказ уже закрыт.");
  tx(() => {
    run("UPDATE orders SET status='cancelled', finished_at=? WHERE id=?", new Date().toISOString(), o.id);
    event(o.id, user, "cancelled", reason || "Без указания причины");
    audit(user, "order.cancel", "order", o.id, `№${o.number}: ${reason}`, o.department_id);
  });
}

export function addItem(user: User, orderId: number, serviceId: number) {
  const o = loadOrderFor(user, orderId);
  if (o.status === "done" || o.status === "cancelled") throw new UserError("Нельзя менять закрытый заказ.");
  const s = get<{ id: number; name: string; price_kop: number; norm_minutes: number }>(
    "SELECT id, name, price_kop, norm_minutes FROM services WHERE id = ? AND org_id = ? AND active = 1", serviceId, user.orgId,
  );
  if (!s) throw new UserError("Услуга недоступна.");
  tx(() => {
    run("INSERT INTO order_items (order_id, service_id, name, price_kop, qty, norm_minutes) VALUES (?, ?, ?, ?, 1, ?)",
      o.id, s.id, s.name, s.price_kop, s.norm_minutes);
    run("UPDATE orders SET total_kop = (SELECT SUM(price_kop*qty) FROM order_items WHERE order_id = ?) WHERE id = ?", o.id, o.id);
    event(o.id, user, "item_added", `${s.name} — ${rub(s.price_kop)}`);
  });
}

export function removeItem(user: User, orderId: number, itemId: number) {
  const o = loadOrderFor(user, orderId);
  if (o.status === "done" || o.status === "cancelled") throw new UserError("Нельзя менять закрытый заказ.");
  const count = get<{ c: number }>("SELECT COUNT(*) AS c FROM order_items WHERE order_id = ?", o.id)!.c;
  if (count <= 1) throw new UserError("В заказе должна остаться хотя бы одна услуга.");
  const it = get<{ name: string; price_kop: number }>("SELECT name, price_kop FROM order_items WHERE id = ? AND order_id = ?", itemId, o.id);
  if (!it) throw new UserError("Позиция не найдена.");
  tx(() => {
    run("DELETE FROM order_items WHERE id = ?", itemId);
    run("UPDATE orders SET total_kop = (SELECT COALESCE(SUM(price_kop*qty),0) FROM order_items WHERE order_id = ?) WHERE id = ?", o.id, o.id);
    event(o.id, user, "item_removed", `${it.name} — ${rub(it.price_kop)}`);
  });
}

export function reassign(user: User, orderId: number, bayId: number | null, employeeId: number | null) {
  if (user.role === "worker") throw new UserError("Недостаточно прав.");
  const o = loadOrderFor(user, orderId);
  if (o.status === "done" || o.status === "cancelled") throw new UserError("Нельзя менять закрытый заказ.");
  try {
    tx(() => {
      if (bayId && bayId !== o.bay_id) assertBayUsable(bayId, o.department_id, o.id);
      if (employeeId) assertEmployeeUsable(employeeId, o.department_id);
      if (o.status === "in_progress" && (!bayId || !employeeId)) throw new UserError("В работе должны быть бокс и исполнитель.");
      run("UPDATE orders SET bay_id = ?, employee_id = ? WHERE id = ?", bayId, employeeId, o.id);
      event(o.id, user, "reassigned", "Изменены бокс или ответственный");
      audit(user, "order.reassign", "order", o.id, `№${o.number}`, o.department_id);
    });
  } catch (e) {
    if (isUniqueError(e)) throw new UserError("Этот бокс только что заняли.");
    throw e;
  }
}

/**
 * Возврат ошибочно закрытого заказа. Завершённый → «В работе» (начисление исполнителю сторнируется:
 * исходная запись остаётся в истории, добавляется обратная), отменённый → «Ожидает».
 */
export function reopenOrder(user: User, orderId: number) {
  if (user.role === "worker") throw new UserError("Вернуть заказ может только администратор или владелец.");
  const o = loadOrderFor(user, orderId);
  if (o.status !== "done" && o.status !== "cancelled") throw new UserError("Вернуть можно только завершённый или отменённый заказ.");
  try {
    tx(() => {
      const now = new Date().toISOString();
      if (o.bay_id) {
        const bay = get<{ maintenance: number; active: number; name: string }>("SELECT maintenance, active, name FROM bays WHERE id = ?", o.bay_id);
        if (!bay || !bay.active || bay.maintenance) throw new UserError("Бокс заказа недоступен. Сначала назначьте другой бокс (кнопка «Назначение» у заказа) или освободите этот.");
        const busy = get<{ plate: string }>("SELECT plate FROM orders WHERE bay_id = ? AND status IN ('waiting','in_progress') AND id <> ?", o.bay_id, o.id);
        if (busy) throw new UserError(`«${bay.name}» сейчас занят: ${busy.plate}. Освободите бокс и повторите.`);
      }
      if (o.status === "done") {
        // сторно начисления: исходная запись становится обычной корректировкой, рядом ложится обратная
        const entries = all<{ id: number; employee_id: number; amount_kop: number }>(
          "SELECT id, employee_id, amount_kop FROM payroll_entries WHERE order_id = ? AND kind = 'percent'", o.id);
        for (const e of entries) {
          run("UPDATE payroll_entries SET order_id = NULL, kind = 'adjustment' WHERE id = ?", e.id);
          run(
            `INSERT INTO payroll_entries (org_id, employee_id, shift_id, order_id, kind, amount_kop, basis, work_at, created_by)
             VALUES (?, ?, NULL, NULL, 'adjustment', ?, ?, ?, ?)`,
            o.org_id, e.employee_id, -e.amount_kop, `Отмена начисления: заказ №${o.number} возвращён в работу`, now, user.id,
          );
        }
        run("UPDATE orders SET status = 'in_progress', finished_at = NULL WHERE id = ?", o.id);
        event(o.id, user, "reopened", "Заказ возвращён в работу, начисление исполнителю отменено");
      } else {
        run("UPDATE orders SET status = 'waiting', finished_at = NULL, started_at = NULL WHERE id = ?", o.id);
        event(o.id, user, "reopened", "Отменённый заказ возвращён в ожидание");
      }
      audit(user, "order.reopen", "order", o.id, `№${o.number} (${o.status})`, o.department_id);
    });
  } catch (e) {
    if (isUniqueError(e)) throw new UserError("Этот бокс только что заняли.");
    throw e;
  }
}

/** Исправление данных заказа: номер, марка, модель, цвет, клиент, комментарий */
export function updateOrderInfo(user: User, orderId: number, d: {
  plate: string; brand: string; model: string; color: string | null; customerName: string; phone: string | null; comment: string | null;
}) {
  const o = loadOrderFor(user, orderId);
  if (user.role === "worker" && (o.status === "done" || o.status === "cancelled")) throw new UserError("Закрытый заказ может править администратор.");
  const plate = normalizePlate(d.plate);
  tx(() => {
    let customerId: number | null = null;
    if (d.customerName) {
      const existing = get<{ id: number }>(
        "SELECT id FROM customers WHERE org_id = ? AND name = ? AND COALESCE(phone,'') = COALESCE(?,'')", user.orgId, d.customerName, d.phone);
      customerId = existing?.id ?? run("INSERT INTO customers (org_id, name, phone) VALUES (?, ?, ?)", user.orgId, d.customerName, d.phone).id;
    }
    run("UPDATE orders SET plate=?, brand=?, model=?, color=?, customer_id=?, comment=? WHERE id=?",
      plate, d.brand, d.model, d.color, customerId, d.comment, o.id);
    event(o.id, user, "edited", `Данные исправлены: ${plate}, ${d.brand} ${d.model}`);
    audit(user, "order.edit", "order", o.id, `№${o.number}`, o.department_id);
  });
}
