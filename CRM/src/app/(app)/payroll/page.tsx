import Link from "next/link";
import { Check } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { all } from "@/lib/db";
import { balance, dayRange, empScope } from "@/lib/queries";
import { dayStartUtc, formatDateTime, localDate, rub } from "@/lib/format";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/action-form";
import { Card, CardHeader, Empty, Field, Input, Notice, PageHeader, Select, LinkButton } from "@/components/ui";
import { createAdjustmentAction, createPaymentAction, payOffAction } from "@/app/actions/admin";

export const metadata = { title: "Зарплаты" };

function monthBounds(month: string, tz: string) {
  const [y, m] = month.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { from: dayStartUtc(first, tz), to: dayStartUtc(next, tz), prev: localDate(new Date(Date.UTC(y, m - 2, 1))).slice(0, 7), next: next.slice(0, 7) };
}

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const sp = await searchParams;
  const curMonth = localDate(new Date(), tz).slice(0, 7);
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : curMonth;
  const mb = monthBounds(month, tz);
  const today = dayRange(tz);
  const es = empScope(user, "e");
  const emps = all<{ id: number; full_name: string }>(
    `SELECT e.id, e.full_name FROM employees e WHERE e.org_id = ? AND ${es.sql} AND (e.active = 1 OR EXISTS (SELECT 1 FROM payroll_entries p WHERE p.employee_id = e.id))
      ORDER BY e.full_name COLLATE NOCASE`, user.orgId, ...es.params);

  const rows = emps.map((e) => ({
    ...e,
    day: balance(e.id, today.from, today.to).accrued,
    month: balance(e.id, mb.from, mb.to),
    all: balance(e.id),
  }));
  const totals = rows.reduce((t, r) => ({ day: t.day + r.day, month: t.month + r.month.accrued, paid: t.paid + r.month.paid, debt: t.debt + r.all.debt }), { day: 0, month: 0, paid: 0, debt: 0 });

  const payments = all<{ id: number; full_name: string; amount_kop: number; paid_at: string; note: string }>(
    `SELECT p.id, e.full_name, p.amount_kop, p.paid_at, p.note FROM payments p JOIN employees e ON e.id = p.employee_id
      WHERE p.org_id = ? AND ${es.sql} AND p.paid_at >= ? AND p.paid_at < ? ORDER BY p.paid_at DESC`, user.orgId, ...es.params, mb.from, mb.to);

  const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  const isOwner = user.role === "owner";

  return (
    <>
      <PageHeader title="Зарплаты" subtitle={user.role === "worker" ? "Ваши начисления и выплаты" : "Начислено и выплачено — отдельные показатели"}
        actions={<div className="flex gap-2 items-center">
          <LinkButton href={`/payroll?month=${mb.prev}`} size="sm">←</LinkButton>
          <span className="text-sm font-medium first-letter:uppercase min-w-32 text-center">{monthLabel}</span>
          {month < curMonth ? <LinkButton href={`/payroll?month=${mb.next}`} size="sm">→</LinkButton> : <span className="w-9" />}
        </div>} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {[["Начислено за день", totals.day], ["Начислено за месяц", totals.month], ["Выплачено за месяц", totals.paid], ["Задолженность (всего)", totals.debt]].map(([l, v]) => (
          <div key={l as string} className="rounded-[10px] border border-line bg-surface p-4"><div className="text-xs text-muted">{l}</div><div className="mt-1 text-xl sm:text-2xl font-semibold num whitespace-nowrap">{rub(v as number)}</div></div>
        ))}
      </div>

      <Card>
        <CardHeader title="Сотрудники" hint="Задолженность = всё начисленное − всё выплаченное" />
        {rows.length === 0 ? <Empty title="Нет данных" /> : (
          <>
          <div className="hidden md:block overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Сотрудник</th><th className="text-right">За день</th><th className="text-right">За месяц</th><th className="text-right">Выплачено (мес.)</th><th className="text-right">Задолженность</th>{isOwner && <th className="text-right">Действие</th>}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">{user.role === "worker" ? r.full_name : <Link href={`/employees/${r.id}`} className="hover:underline">{r.full_name}</Link>}</td>
                    <td className="text-right num">{rub(r.day)}</td>
                    <td className="text-right num">{rub(r.month.accrued)}</td>
                    <td className="text-right num">{rub(r.month.paid)}</td>
                    <td className={`text-right num font-medium ${r.all.debt > 0 ? "text-warn" : ""}`}>{rub(r.all.debt)}</td>
                    {isOwner && <td className="text-right w-36">{r.all.debt > 0 ? <ConfirmAction action={payOffAction} hidden={{ employeeId: r.id, expected: r.all.debt }} trigger={<><Check className="size-4" aria-hidden />Выплачено</>}
                            triggerVariant="secondary" variant="primary" title={`Выплатить ${r.full_name}?`}
                            text={`Будет записана выплата на всю задолженность: ${rub(r.all.debt)}. Деньги вы выдаёте сами, система только фиксирует выплату.`} confirmLabel={`Выплачено · ${rub(r.all.debt)}`} /> : <span className="text-xs text-muted">всё выплачено</span>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="md:hidden divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-semibold">{user.role === "worker" ? r.full_name : <Link href={`/employees/${r.id}`}>{r.full_name}</Link>}</div>
                  <div className="text-right">
                    <div className="text-xs text-muted">Задолженность</div>
                    <div className={`num font-semibold ${r.all.debt > 0 ? "text-warn" : ""}`}>{rub(r.all.debt)}</div>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div><dt className="text-xs text-muted">За день</dt><dd className="num">{rub(r.day)}</dd></div>
                  <div><dt className="text-xs text-muted">За месяц</dt><dd className="num">{rub(r.month.accrued)}</dd></div>
                  <div><dt className="text-xs text-muted">Выплачено</dt><dd className="num">{rub(r.month.paid)}</dd></div>
                </dl>
                {isOwner && r.all.debt > 0 && <div className="mt-3 [&>button]:w-full">{<ConfirmAction action={payOffAction} hidden={{ employeeId: r.id, expected: r.all.debt }} trigger={<><Check className="size-4" aria-hidden />Выплачено</>}
                            triggerVariant="primary" variant="primary" title={`Выплатить ${r.full_name}?`}
                            text={`Будет записана выплата на всю задолженность: ${rub(r.all.debt)}. Деньги вы выдаёте сами, система только фиксирует выплату.`} confirmLabel={`Выплачено · ${rub(r.all.debt)}`} />}</div>}
              </li>
            ))}
          </ul>
          </>
        )}
      </Card>

      <div className="mt-4 grid lg:grid-cols-2 gap-4 items-start">
        <Card>
          <CardHeader title="История выплат" hint={monthLabel} />
          {payments.length === 0 ? <Empty title="Выплат за месяц не было" /> : (
            <ul className="divide-y divide-line text-sm">
              {payments.map((p) => (
                <li key={p.id} className="px-4 py-2.5"><div className="flex justify-between"><span className="font-medium">{p.full_name}</span><span className="num font-medium">{rub(p.amount_kop)}</span></div>
                  <div className="text-xs text-muted">{formatDateTime(p.paid_at, tz)} · {p.note}</div></li>
              ))}
            </ul>
          )}
        </Card>

        {isOwner ? (
          <div className="space-y-4">
            <Card>
              <CardHeader title="Записать выплату" hint="Фактически выданные деньги" />
              <ActionForm action={createPaymentAction} resetOnSuccess className="px-4 pb-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Сотрудник" required><Select name="employeeId" required defaultValue=""><option value="" disabled>Выберите</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</Select></Field>
                  <Field label="Сумма, ₽" required><Input name="amount" inputMode="decimal" required /></Field>
                </div>
                <Field label="Основание" required><Input name="note" required maxLength={200} placeholder="Аванс, расчёт за неделю…" /></Field>
                <SubmitButton variant="secondary">Записать выплату</SubmitButton>
              </ActionForm>
            </Card>
            <Card>
              <CardHeader title="Корректировка начислений" hint="Премия или удержание с обязательным основанием" />
              <ActionForm action={createAdjustmentAction} resetOnSuccess className="px-4 pb-4 space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Сотрудник" required className="col-span-3 sm:col-span-1"><Select name="employeeId" required defaultValue=""><option value="" disabled>Выберите</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</Select></Field>
                  <Field label="Тип"><Select name="sign" defaultValue="plus"><option value="plus">Премия</option><option value="minus">Удержание</option></Select></Field>
                  <Field label="Сумма, ₽" required><Input name="amount" inputMode="decimal" required /></Field>
                </div>
                <Field label="Основание" required><Input name="note" required maxLength={200} /></Field>
                <SubmitButton variant="secondary">Записать</SubmitButton>
              </ActionForm>
            </Card>
          </div>
        ) : <Notice>Выплаты и корректировки записывает владелец.</Notice>}
      </div>
    </>
  );
}
