import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Trash2 } from "lucide-react";
import { requireUser, getTimezone, canAccessDept } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { balance, listServices } from "@/lib/queries";
import { ROLE_LABEL, bpToInput, formatDateTime, kopToInput, rub, type Role } from "@/lib/format";
import { schemeLabel } from "@/lib/payroll";
import { ActionForm, ConfirmAction, QuickAction, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, Empty, Field, Input, PageHeader, Select, Stat } from "@/components/ui";
import { StatusBadge } from "@/components/domain";
import { payOffAction, removeEmployeeAction, resetPasswordAction, restoreEmployeeAction, saveRuleAction, updateEmployeeAction } from "@/app/actions/admin";

export const metadata = { title: "Сотрудник" };

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["owner", "admin"]);
  const tz = getTimezone(user.orgId);
  const { id } = await params;
  const e = get<{ id: number; full_name: string; phone: string | null; active: number; department_id: number; profile_id: number | null }>(
    "SELECT id, full_name, phone, active, department_id, profile_id FROM employees WHERE id = ? AND org_id = ?", Number(id), user.orgId);
  if (!e || !canAccessDept(user, e.department_id)) notFound();
  const profile = e.profile_id ? get<{ login: string; role: Role }>("SELECT login, role FROM profiles WHERE id = ?", e.profile_id) : undefined;
  const dept = get<{ name: string }>("SELECT name FROM departments WHERE id = ?", e.department_id)!;
  const bal = balance(e.id);

  const base = get<{ fixed_per_shift_kop: number; percent_bp: number }>(
    "SELECT fixed_per_shift_kop, percent_bp FROM payroll_rules WHERE employee_id = ? AND service_id IS NULL AND valid_to IS NULL", e.id);
  const overrides = all<{ service_id: number; name: string; percent_bp: number }>(
    `SELECT r.service_id, s.name, r.percent_bp FROM payroll_rules r JOIN services s ON s.id = r.service_id
      WHERE r.employee_id = ? AND r.service_id IS NOT NULL AND r.valid_to IS NULL ORDER BY s.name`, e.id);
  const services = listServices(user.orgId);
  const shifts = all<{ id: number; started_at: string; ended_at: string | null; orders_count: number | null; earned_kop: number | null }>(
    "SELECT id, started_at, ended_at, orders_count, earned_kop FROM shifts WHERE employee_id = ? ORDER BY started_at DESC LIMIT 10", e.id);
  const orders = all<{ id: number; number: number; plate: string; status: string; finished_at: string | null; total_kop: number }>(
    "SELECT id, number, plate, status, finished_at, total_kop FROM orders WHERE employee_id = ? ORDER BY received_at DESC LIMIT 10", e.id);
  const entries = all<{ id: number; amount_kop: number; basis: string; work_at: string }>(
    "SELECT id, amount_kop, basis, work_at FROM payroll_entries WHERE employee_id = ? ORDER BY work_at DESC, id DESC LIMIT 15", e.id);
  const pays = all<{ id: number; amount_kop: number; note: string; paid_at: string }>(
    "SELECT id, amount_kop, note, paid_at FROM payments WHERE employee_id = ? ORDER BY paid_at DESC LIMIT 15", e.id);
  const isOwner = user.role === "owner";

  return (
    <>
      <Link href="/employees" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink mb-3"><ArrowLeft className="size-4" aria-hidden />Сотрудники</Link>
      <PageHeader title={e.full_name} subtitle={`${profile ? ROLE_LABEL[profile.role] : "Без доступа в систему"} · ${dept.name}`}
        actions={<>
          {e.active ? <Badge tone="ok">Активен</Badge> : <Badge>Неактивен</Badge>}
          {isOwner && bal.debt > 0 && (
            <ConfirmAction action={payOffAction} hidden={{ employeeId: e.id, expected: bal.debt }} trigger="Выплачено" triggerVariant="primary" triggerSize="md" variant="primary"
              title={`Выплатить ${e.full_name}?`} text={`Будет записана выплата на всю задолженность: ${rub(bal.debt)}.`} confirmLabel={`Выплачено · ${rub(bal.debt)}`} />
          )}
        </>} />

      <div className="grid grid-cols-3 gap-3 mb-4">
        <Stat label="Начислено всего" value={rub(bal.accrued)} />
        <Stat label="Выплачено" value={rub(bal.paid)} />
        <Stat label={bal.debt >= 0 ? "К выплате" : "Переплата"} value={rub(Math.abs(bal.debt))} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Профиль" />
            <ActionForm action={updateEmployeeAction} className="px-4 pb-4 space-y-3">
              <input type="hidden" name="id" value={e.id} />
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Имя и фамилия" required><Input name="fullName" defaultValue={e.full_name} required /></Field>
                <Field label="Телефон"><Input name="phone" type="tel" defaultValue={e.phone ?? ""} /></Field>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={!!e.active} className="size-4 accent-[var(--accent)]" />Активен (может входить и принимать заказы)</label>
              {profile && <p className="text-xs text-muted">Логин: <span className="font-medium text-ink">{profile.login}</span></p>}
              <SubmitButton variant="secondary">Сохранить</SubmitButton>
            </ActionForm>
            {profile && (
              <ActionForm action={resetPasswordAction} resetOnSuccess className="px-4 pb-4 pt-4 border-t border-line flex items-end gap-2">
                <input type="hidden" name="id" value={e.id} />
                <Field label="Новый пароль" className="flex-1"><Input name="password" type="password" minLength={10} autoComplete="new-password" /></Field>
                <SubmitButton variant="secondary">Сменить</SubmitButton>
              </ActionForm>
            )}
          </Card>

          <Card>
            <CardHeader title={e.active ? "Убрать сотрудника" : "Сотрудник убран"} icon={Trash2} />
            <div className="px-4 pb-4 space-y-3">
              {e.active ? (
                <>
                  <p className="text-sm text-muted">Уволился или больше не работает? Сотрудник пропадёт из списков и не сможет войти. Заказы, смены и начисления сохранятся в учёте. Если истории нет совсем, карточка удалится.</p>
                  <ConfirmAction action={removeEmployeeAction} hidden={{ id: e.id }} trigger={<><Trash2 className="size-4" aria-hidden />Убрать сотрудника</>} triggerVariant="danger" triggerSize="md"
                    title={`Убрать «${e.full_name}»?`} text={bal.debt > 0 ? `Есть невыплаченная задолженность: ${rub(bal.debt)}. Сотрудник будет скрыт, но долг останется в учёте.` : "Сотрудник будет скрыт из списков, вход закроется."} confirmLabel="Убрать" />
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">Сотрудник скрыт из списков, вход закрыт. Верните его, если он снова работает.</p>
                  <QuickAction action={restoreEmployeeAction} hidden={{ id: e.id }} variant="secondary">Вернуть сотрудника</QuickAction>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Схема оплаты" hint={base ? schemeLabel(base.fixed_per_shift_kop, base.percent_bp) : "Не задана — начислений не будет"} />
            <div className="px-4 pb-4 space-y-4">
              {isOwner ? (
                <>
                  <ActionForm action={saveRuleAction} className="space-y-3">
                    <input type="hidden" name="employeeId" value={e.id} />
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Фикс за смену, ₽" hint="0 — без фикса"><Input name="fixed" inputMode="decimal" defaultValue={kopToInput(base?.fixed_per_shift_kop ?? 0)} /></Field>
                      <Field label="Процент от услуг, %" hint="0 — без процента"><Input name="percent" inputMode="decimal" defaultValue={bpToInput(base?.percent_bp ?? 0)} /></Field>
                    </div>
                    <SubmitButton variant="secondary">Сохранить схему</SubmitButton>
                  </ActionForm>
                  <ActionForm action={saveRuleAction} resetOnSuccess className="pt-4 border-t border-line space-y-3">
                    <input type="hidden" name="employeeId" value={e.id} />
                    <div className="text-sm font-medium">Особая ставка для услуги</div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Услуга"><Select name="serviceId" required defaultValue=""><option value="" disabled>Выберите</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
                      <Field label="Процент, %" hint="0 — убрать особую ставку"><Input name="percent" inputMode="decimal" required /></Field>
                    </div>
                    <SubmitButton variant="secondary">Сохранить</SubmitButton>
                  </ActionForm>
                </>
              ) : <p className="text-sm text-muted">Менять схему оплаты может только владелец.</p>}
              {overrides.length > 0 && (
                <ul className="text-sm space-y-1 pt-2">
                  {overrides.map((o) => <li key={o.service_id} className="flex justify-between"><span>{o.name}</span><span className="num">{bpToInput(o.percent_bp)} %</span></li>)}
                </ul>
              )}
              <p className="text-xs text-muted">Новая ставка действует только для будущих заказов и смен. Уже созданные начисления не пересчитываются.</p>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="История смен" />
            {shifts.length === 0 ? <Empty title="Смен не было" /> : (
              <ul className="divide-y divide-line text-sm">
                {shifts.map((s) => (
                  <li key={s.id} className="px-4 py-2.5 flex justify-between gap-3">
                    <span className="num">{formatDateTime(s.started_at, tz)} — {s.ended_at ? formatDateTime(s.ended_at, tz) : <Badge tone="ok">идёт</Badge>}</span>
                    <span className="text-muted num">{s.ended_at ? `${s.orders_count ?? 0} зак. · ${rub(s.earned_kop ?? 0)}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Выполненные заказы" />
            {orders.length === 0 ? <Empty title="Заказов нет" /> : (
              <ul className="divide-y divide-line text-sm">
                {orders.map((o) => (
                  <li key={o.id}><Link href={`/orders/${o.id}`} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-surface2/60">
                    <span className="num font-medium">{o.plate} <span className="text-muted font-normal">№{o.number}</span></span>
                    <span className="flex items-center gap-3"><StatusBadge status={o.status} /><span className="num w-20 text-right">{rub(o.total_kop)}</span></span>
                  </Link></li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Начисления и выплаты" />
            <ul className="divide-y divide-line text-sm">
              {entries.map((x) => (
                <li key={`e${x.id}`} className="px-4 py-2.5"><div className="flex justify-between"><span className="text-muted">{formatDateTime(x.work_at, tz)} · начислено</span><span className="num font-medium">{rub(x.amount_kop)}</span></div><div className="text-xs text-muted mt-0.5">{x.basis}</div></li>
              ))}
              {pays.map((x) => (
                <li key={`p${x.id}`} className="px-4 py-2.5"><div className="flex justify-between"><span className="text-muted">{formatDateTime(x.paid_at, tz)} · выплата</span><span className="num font-medium text-ok">−{rub(x.amount_kop)}</span></div><div className="text-xs text-muted mt-0.5">{x.note}</div></li>
              ))}
              {entries.length + pays.length === 0 && <li><Empty title="Операций нет" /></li>}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
