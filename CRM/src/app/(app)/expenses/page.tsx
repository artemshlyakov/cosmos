import Link from "next/link";
import { Trash2 } from "lucide-react";
import { requireUser, getTimezone, visibleDepartments } from "@/lib/auth";
import { all } from "@/lib/db";
import { EXPENSE_CATEGORIES, dayStartUtc, formatDate, localDate, rub } from "@/lib/format";
import { createExpenseAction, deleteExpenseAction } from "@/app/actions/admin";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/action-form";
import { DatePicker } from "@/components/date-picker";
import { Card, CardHeader, Empty, Field, Input, LinkButton, PageHeader, Select } from "@/components/ui";

export const metadata = { title: "Расходы" };

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser(["owner"]);
  const tz = getTimezone(user.orgId);
  const sp = await searchParams;
  const today = localDate(new Date(), tz);
  const cur = today.slice(0, 7);
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : cur;
  const [y, m] = month.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const from = dayStartUtc(`${month}-01`, tz);
  const to = dayStartUtc(`${next}-01`, tz);

  const rows = all<{ id: number; category: string; amount_kop: number; spent_at: string; note: string | null; dept: string | null }>(
    `SELECT e.id, e.category, e.amount_kop, e.spent_at, e.note, d.name AS dept FROM expenses e LEFT JOIN departments d ON d.id = e.department_id
      WHERE e.org_id = ? AND e.spent_at >= ? AND e.spent_at < ? ORDER BY e.spent_at DESC, e.id DESC`, user.orgId, from, to);
  const total = rows.reduce((s, r) => s + r.amount_kop, 0);
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount_kop);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  const depts = visibleDepartments(user);

  return (
    <>
      <PageHeader title="Расходы" subtitle="Химия, аренда, налоги — вычитаются из выручки при расчёте прибыли"
        actions={<div className="flex gap-2 items-center">
          <LinkButton href={`/expenses?month=${prev}`} size="sm">←</LinkButton>
          <span className="text-sm font-medium min-w-32 text-center">{MONTHS[m - 1]} {y}</span>
          {month < cur ? <LinkButton href={`/expenses?month=${next}`} size="sm">→</LinkButton> : <span className="w-9" />}
        </div>} />

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4">
            <div className="text-xs text-muted">Расходы за месяц</div>
            <div className="text-2xl font-semibold num mt-1">{rub(total)}</div>
            {cats.length > 0 && (
              <ul className="mt-4 space-y-2.5">
                {cats.map(([name, sum]) => (
                  <li key={name}>
                    <div className="flex justify-between text-sm"><span>{name}</span><span className="num">{rub(sum)} <span className="text-muted">· {Math.round((sum / total) * 100)}%</span></span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface2 overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, Math.round((sum / total) * 100))}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Записи" />
            {rows.length === 0 ? <Empty title="Расходов за месяц нет" hint="Добавьте первый расход справа." /> : (
              <ul className="divide-y divide-line">
                {rows.map((r) => (
                  <li key={r.id} className="px-4 py-3 flex items-center gap-3 row-enter">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm">{r.category}{r.dept ? <span className="text-muted font-normal"> · {r.dept}</span> : null}</div>
                      <div className="text-xs text-muted truncate">{formatDate(r.spent_at, tz)}{r.note ? ` · ${r.note}` : ""}</div>
                    </div>
                    <div className="num font-semibold">{rub(r.amount_kop)}</div>
                    <ConfirmAction action={deleteExpenseAction} hidden={{ id: r.id }} trigger={<Trash2 className="size-4" aria-label="Удалить расход" />} triggerVariant="ghost"
                      title="Удалить расход?" text={`${r.category}: ${rub(r.amount_kop)} будет удалён, прибыль за период пересчитается.`} confirmLabel="Удалить" />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Добавить расход" />
          <ActionForm action={createExpenseAction} resetOnSuccess className="px-4 pb-4 space-y-3">
            <Field label="Категория" required>
              <Select name="category" defaultValue={EXPENSE_CATEGORIES[0]}>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Сумма, ₽" required><Input name="amount" inputMode="decimal" required placeholder="0" /></Field>
              <Field label="Дата"><DatePicker name="spentAt" defaultValue={today} aria-label="Дата расхода" /></Field>
            </div>
            {depts.length > 1 && (
              <Field label="Подразделение" hint="Пусто — общий расход">
                <Select name="departmentId" defaultValue=""><option value="">Общий</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
              </Field>
            )}
            <Field label="Комментарий"><Input name="note" maxLength={200} placeholder="Например, шампунь 20 л" /></Field>
            <SubmitButton className="w-full">Записать расход</SubmitButton>
          </ActionForm>
        </Card>
      </div>
      <p className="text-xs text-muted mt-4"><Link href="/stats" className="text-accent hover:underline">Прибыль по периодам — в статистике</Link>. Зарплата в расходы не вносится: она берётся из начислений автоматически.</p>
    </>
  );
}
