import { requireUser, getTimezone, visibleDepartments } from "@/lib/auth";
import { all } from "@/lib/db";
import { listBays } from "@/lib/queries";
import { formatDateTime } from "@/lib/format";
import { archiveBayAction, saveBayAction, saveDepartmentAction, saveSettingsAction } from "@/app/actions/admin";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, Empty, Field, Input, PageHeader, Select } from "@/components/ui";

export const metadata = { title: "Настройки" };

// Понятные названия событий журнала вместо технических кодов
const ACTION_LABEL: Record<string, string> = {
  "auth.login": "Вход в систему", "system.setup": "Первая настройка", "order.create": "Принят заказ", "order.start": "Начата работа",
  "order.complete": "Заказ завершён", "order.cancel": "Заказ отменён", "order.reassign": "Изменено назначение", "order.photos": "Загружены фото",
  "order.photo.delete": "Удалено фото", "shift.open": "Открыта смена", "shift.close": "Закрыта смена", "payment.create": "Записана выплата",
  "payment.payoff": "Выплачена вся задолженность", "payroll.adjustment": "Корректировка начислений", "payroll.rule": "Изменена схема оплаты",
  "employee.create": "Добавлен сотрудник", "employee.update": "Изменён сотрудник", "employee.password_reset": "Сброшен пароль",
  "service.create": "Добавлена услуга", "service.update": "Изменена услуга", "bay.create": "Добавлен бокс", "bay.update": "Изменён бокс",
  "bay.archive": "Бокс убран", "department.create": "Добавлено подразделение", "settings.update": "Изменены настройки",
};

export default async function SettingsPage() {
  const user = await requireUser(["owner", "admin"]);
  const tz = getTimezone(user.orgId);
  const isOwner = user.role === "owner";
  const bays = listBays(user);
  const depts = visibleDepartments(user);
  const logs = all<{ id: number; action: string; detail: string | null; created_at: string; who: string | null }>(
    `SELECT a.id, a.action, a.detail, a.created_at, p.full_name AS who FROM audit_logs a LEFT JOIN profiles p ON p.id = a.profile_id
      WHERE a.org_id = ? ${isOwner ? "" : "AND (a.department_id = ?)"} ORDER BY a.id DESC LIMIT 40`,
    user.orgId, ...(isOwner ? [] : [user.departmentId ?? -1]),
  );

  return (
    <>
      <PageHeader title="Настройки" />
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4">
          <Card id="bays">
            <CardHeader title="Боксы" hint="Количество не ограничено. Бокс на обслуживании не принимает заказы." />
            <ul className="divide-y divide-line">
              {bays.map((b) => (
                <li key={b.id} className="px-4 py-3">
                  <ActionForm action={saveBayAction} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <input type="hidden" name="id" value={b.id} />
                    <Input name="name" defaultValue={b.name} aria-label="Название бокса" className="basis-full sm:basis-0 sm:flex-1 sm:min-w-32" />
                    <label className="flex items-center gap-2 text-sm min-h-10"><input type="checkbox" name="maintenance" defaultChecked={!!b.maintenance} className="size-4 accent-[var(--accent)]" />Обслуживание</label>
                    <SubmitButton variant="secondary" size="sm" className="ml-auto">Сохранить</SubmitButton>
                  </ActionForm>
                  <div className="mt-1">
                    <ConfirmAction action={archiveBayAction} hidden={{ id: b.id }} trigger="Убрать" triggerVariant="ghost" title={`Убрать «${b.name}»?`}
                      text="Бокс исчезнет из списков, история заказов сохранится." confirmLabel="Убрать" />
                  </div>
                </li>
              ))}
              {bays.length === 0 && <li><Empty title="Боксов нет" /></li>}
            </ul>
            <ActionForm action={saveBayAction} resetOnSuccess className="p-4 border-t border-line flex flex-wrap gap-2 items-end">
              <Field label="Новый бокс" className="flex-1 min-w-32"><Input name="name" placeholder="Бокс 1" required /></Field>
              {depts.length > 1 ? <Field label="Подразделение"><Select name="departmentId" defaultValue={depts[0].id}>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field> : <input type="hidden" name="departmentId" value={depts[0]?.id ?? ""} />}
              <SubmitButton>Добавить</SubmitButton>
            </ActionForm>
          </Card>

          {isOwner && (
            <Card>
              <CardHeader title="Организация" />
              <ActionForm action={saveSettingsAction} className="px-4 pb-4 space-y-3">
                <Field label="Часовой пояс" hint="Определяет границы дня в отчётах и отображение времени. Пример: Europe/Moscow"><Input name="timezone" defaultValue={tz} required /></Field>
                <SubmitButton variant="secondary">Сохранить</SubmitButton>
              </ActionForm>
              <div className="px-4 pb-4 pt-4 border-t border-line">
                <div className="text-sm font-medium mb-2">Подразделения</div>
                <div className="flex flex-wrap gap-2 mb-3">{depts.map((d) => <Badge key={d.id} tone="info">{d.name}</Badge>)}</div>
                <ActionForm action={saveDepartmentAction} resetOnSuccess className="flex gap-2">
                  <Input name="name" placeholder="Новое подразделение" aria-label="Название подразделения" required />
                  <SubmitButton variant="secondary">Добавить</SubmitButton>
                </ActionForm>
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Журнал действий" hint="Последние 40 важных операций" />
            {logs.length === 0 ? <Empty title="Записей пока нет" /> : (
              <ul className="divide-y divide-line text-sm max-h-96 overflow-y-auto">
                {logs.map((l) => (
                  <li key={l.id} className="px-4 py-2">
                    <div className="flex justify-between gap-2"><span className="font-medium">{ACTION_LABEL[l.action] ?? l.action}</span><span className="text-xs text-muted num shrink-0">{formatDateTime(l.created_at, tz)}</span></div>
                    <div className="text-xs text-muted">{l.who ?? "система"}{l.detail ? ` · ${l.detail}` : ""}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
