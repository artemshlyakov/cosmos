import { requireUser, getTimezone } from "@/lib/auth";
import { all } from "@/lib/db";
import { empScope, listEmployees, listBays } from "@/lib/queries";
import { formatDateTime, formatDuration, rub } from "@/lib/format";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, Empty, Field, PageHeader, Select } from "@/components/ui";
import { Elapsed } from "@/components/client-bits";
import { closeShiftAction, openShiftAction } from "@/app/actions/admin";

export const metadata = { title: "Смены" };

export default async function ShiftsPage() {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const es = empScope(user, "e");
  const open = all<{ id: number; employee_id: number; full_name: string; started_at: string; bay_name: string | null; dept: string; orders_now: number }>(
    `SELECT s.id, s.employee_id, e.full_name, s.started_at, b.name AS bay_name, d.name AS dept,
            (SELECT COUNT(*) FROM orders o WHERE o.employee_id = s.employee_id AND o.status IN ('waiting','in_progress')) AS orders_now
       FROM shifts s JOIN employees e ON e.id = s.employee_id JOIN departments d ON d.id = s.department_id LEFT JOIN bays b ON b.id = s.bay_id
      WHERE s.ended_at IS NULL AND s.org_id = ? AND ${es.sql} ORDER BY s.started_at`,
    user.orgId, ...es.params,
  );
  const history = all<{ id: number; full_name: string; started_at: string; ended_at: string; orders_count: number | null; earned_kop: number | null; bay_name: string | null }>(
    `SELECT s.id, e.full_name, s.started_at, s.ended_at, s.orders_count, s.earned_kop, b.name AS bay_name
       FROM shifts s JOIN employees e ON e.id = s.employee_id LEFT JOIN bays b ON b.id = s.bay_id
      WHERE s.ended_at IS NOT NULL AND s.org_id = ? AND ${es.sql} ORDER BY s.ended_at DESC LIMIT 30`,
    user.orgId, ...es.params,
  );
  const openIds = new Set(open.map((s) => s.employee_id));
  const candidates = listEmployees(user, true).filter((e) => !openIds.has(e.id));
  const bays = listBays(user);
  const myOpen = user.employeeId ? open.find((s) => s.employee_id === user.employeeId) : undefined;

  return (
    <>
      <PageHeader title="Смены" subtitle="Открытие и закрытие смен, журнал за последние 30 смен" />

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader title="Сейчас на смене" />
            {open.length === 0 ? <Empty title="Открытых смен нет" hint="Откройте смену, чтобы назначать на сотрудника заказы." /> : (
              <ul className="divide-y divide-line">
                {open.map((s) => (
                  <li key={s.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 row-enter">
                    <div>
                      <div className="font-medium">{s.full_name} <Badge tone="ok">На смене</Badge></div>
                      <div className="text-xs text-muted mt-0.5">с {formatDateTime(s.started_at, tz)} · <Elapsed since={s.started_at} />{s.bay_name ? ` · ${s.bay_name}` : ""} · {s.dept}</div>
                    </div>
                    {(user.role !== "worker" || s.employee_id === user.employeeId) && (
                      <ConfirmAction action={closeShiftAction} hidden={{ shiftId: s.id }} trigger="Закрыть смену" triggerVariant="secondary" triggerSize="md"
                        title="Закрыть смену?" variant="primary"
                        text={s.orders_now > 0 ? `У сотрудника ${s.orders_now} активных заказов. Заказы «В работе» нужно завершить до закрытия.` : "Будут зафиксированы время окончания, число заказов и начисления за смену."}
                        confirmLabel="Закрыть смену" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Журнал смен" />
            {history.length === 0 ? <Empty title="Закрытых смен пока нет" /> : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead><tr><th>Сотрудник</th><th>Начало</th><th>Окончание</th><th>Длительность</th><th className="text-right">Заказов</th><th className="text-right">Начислено</th></tr></thead>
                  <tbody>
                    {history.map((s) => (
                      <tr key={s.id}>
                        <td className="font-medium">{s.full_name}</td>
                        <td className="num text-muted whitespace-nowrap">{formatDateTime(s.started_at, tz)}</td>
                        <td className="num text-muted whitespace-nowrap">{formatDateTime(s.ended_at, tz)}</td>
                        <td className="num">{formatDuration((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 60000)}</td>
                        <td className="text-right num">{s.orders_count ?? 0}</td>
                        <td className="text-right num">{rub(s.earned_kop ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Открыть смену" />
          {user.role === "worker" && myOpen ? (
            <p className="px-4 pb-4 text-sm text-muted">Ваша смена уже открыта. Чтобы открыть новую, сначала закройте текущую.</p>
          ) : user.role === "worker" && !user.employeeId ? (
            <p className="px-4 pb-4 text-sm text-muted">Учётная запись не привязана к карточке сотрудника.</p>
          ) : candidates.length === 0 && user.role !== "worker" ? (
            <p className="px-4 pb-4 text-sm text-muted">Нет сотрудников без открытой смены. Добавьте сотрудников в разделе «Сотрудники».</p>
          ) : (
            <ActionForm action={openShiftAction} className="px-4 pb-4 space-y-3">
              {user.role !== "worker" && (
                <Field label="Сотрудник" required>
                  <Select name="employeeId" required defaultValue="">
                    <option value="" disabled>Выберите</option>
                    {candidates.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                  </Select>
                </Field>
              )}
              <Field label="Рабочий бокс" hint="Необязательно">
                <Select name="bayId" defaultValue="">
                  <option value="">Без закрепления</option>
                  {bays.filter((b) => user.role === "owner" || b.department_id === user.departmentId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </Field>
              <SubmitButton size="lg" className="w-full">Открыть смену</SubmitButton>
              <p className="text-xs text-muted">Время начала и подразделение фиксируются автоматически. Две смены одновременно открыть нельзя.</p>
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
