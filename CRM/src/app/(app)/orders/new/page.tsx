import { requireUser, visibleDepartments } from "@/lib/auth";
import { all } from "@/lib/db";
import { knownVehicles, listBays, listEmployees, listServices } from "@/lib/queries";
import { OrderForm } from "@/components/order-form";
import { PageHeader, Notice, LinkButton } from "@/components/ui";

export const metadata = { title: "Приём машины" };

export default async function NewOrderPage() {
  const user = await requireUser();
  const services = listServices(user.orgId);
  const bays = listBays(user).map((b) => ({ id: b.id, name: b.name, department_id: b.department_id, busy: !!b.order_id, maintenance: !!b.maintenance }));
  const shifts = all<{ employee_id: number; bay_id: number | null }>("SELECT employee_id, bay_id FROM shifts WHERE ended_at IS NULL AND org_id = ?", user.orgId);
  const onShift = new Set(shifts.map((s) => s.employee_id));
  const shiftBay = new Map(shifts.map((s) => [s.employee_id, s.bay_id]));
  const employees = listEmployees(user, true).map((e) => ({ id: e.id, full_name: e.full_name, department_id: e.department_id, onShift: onShift.has(e.id), bayId: shiftBay.get(e.id) ?? null }));
  const departments = visibleDepartments(user);

  const workerWithoutShift = user.role === "worker" && user.employeeId && !onShift.has(user.employeeId);

  return (
    <>
      <PageHeader title="Приём машины" subtitle="Заполните данные автомобиля, выберите услуги и бокс" />
      {workerWithoutShift && (
        <div className="mb-4"><Notice tone="warn">У вас нет открытой смены. Заказ можно принять, но начать работу получится только после открытия смены. <LinkButton href="/shifts" size="sm" className="ml-2">Открыть смену</LinkButton></Notice></div>
      )}
      {user.role === "worker" && !user.employeeId ? (
        <Notice tone="bad">Ваша учётная запись не привязана к карточке сотрудника. Обратитесь к администратору.</Notice>
      ) : (
        <OrderForm vehicles={knownVehicles(user)} services={services} bays={bays} employees={employees} departments={departments} lockedEmployeeId={user.role === "worker" ? user.employeeId : null} />
      )}
    </>
  );
}
