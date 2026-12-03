import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { orderScope } from "@/lib/queries";
import { formatDateTime, rub } from "@/lib/format";
import { Card, CardHeader, Empty, Field, Input, PageHeader, Select, Stat } from "@/components/ui";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/action-form";
import { mergeCustomersAction, updateCustomerAction } from "@/app/actions/admin";
import { Plate } from "@/components/plate";
import { StatusBadge } from "@/components/domain";

export const metadata = { title: "Клиент" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["owner", "admin"]);
  const tz = getTimezone(user.orgId);
  const { id } = await params;
  const c = get<{ id: number; name: string; phone: string | null; created_at: string }>(
    "SELECT id, name, phone, created_at FROM customers WHERE id = ? AND org_id = ?", Number(id), user.orgId);
  if (!c) notFound();
  const sc = orderScope(user, "o");
  const orders = all<{ id: number; number: number; plate: string; brand: string; model: string; color: string | null; status: string; received_at: string; total_kop: number; services: string | null; employee: string | null }>(
    `SELECT o.id, o.number, o.plate, o.brand, o.model, o.color, o.status, o.received_at, o.total_kop,
            (SELECT group_concat(name, ', ') FROM order_items WHERE order_id = o.id) AS services, e.full_name AS employee
       FROM orders o LEFT JOIN employees e ON e.id = o.employee_id
      WHERE o.customer_id = ? AND ${sc.sql} ORDER BY o.received_at DESC`, c.id, ...sc.params);
  if (user.role !== "owner" && orders.length === 0) notFound();

  const cars = new Map<string, { brand: string; model: string; color: string | null; visits: number }>();
  for (const o of orders) {
    const x = cars.get(o.plate) ?? { brand: o.brand, model: o.model, color: o.color, visits: 0 };
    x.visits++; cars.set(o.plate, x);
  }
  const digits = (s: string | null) => (s ?? "").replace(/\D/g, "");
  const others = user.role === "owner"
    ? all<{ id: number; name: string; phone: string | null }>("SELECT id, name, phone FROM customers WHERE org_id = ? AND id <> ? ORDER BY name COLLATE NOCASE LIMIT 500", user.orgId, c.id)
    : [];
  const likelyDuplicates = others.filter((x) => (digits(c.phone).length >= 7 && digits(x.phone) === digits(c.phone)) || x.name.trim().toLowerCase() === c.name.trim().toLowerCase());
  const done = orders.filter((o) => o.status === "done");
  const spent = done.reduce((s, o) => s + o.total_kop, 0);

  return (
    <>
      <Link href="/customers" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink mb-3"><ArrowLeft className="size-4" aria-hidden />Все клиенты</Link>
      <PageHeader title={c.name} subtitle={c.phone ?? "Телефон не указан"} />
      <div className="grid grid-cols-3 gap-3 mb-4">
        <Stat label="Визитов" value={orders.length} />
        <Stat label="Выполнено" value={done.length} />
        <Stat label="Потратил" value={rub(spent)} hint={done.length ? `Средний чек ${rub(Math.round(spent / done.length))}` : undefined} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <Card>
          <CardHeader title="Автомобили" />
          <ul className="px-4 pb-4 space-y-3">
            {[...cars].map(([plate, v]) => (
              <li key={plate} className="flex items-center gap-3">
                <Plate value={plate} />
                <div className="text-sm"><div>{v.brand} {v.model}{v.color ? `, ${v.color}` : ""}</div><div className="text-xs text-muted">визитов: {v.visits}</div></div>
              </li>
            ))}
            {cars.size === 0 && <li className="text-sm text-muted">Нет данных</li>}
          </ul>
        </Card>
        <div className="lg:col-span-3 grid lg:grid-cols-2 gap-4 order-last">
          <Card>
            <CardHeader title="Исправить данные клиента" hint="Имя и телефон изменятся во всех его заказах" />
            <ActionForm action={updateCustomerAction} className="px-4 pb-4 space-y-3">
              <input type="hidden" name="id" value={c.id} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Имя" required><Input name="name" defaultValue={c.name} required /></Field>
                <Field label="Телефон"><Input name="phone" type="tel" defaultValue={c.phone ?? ""} /></Field>
              </div>
              <SubmitButton variant="secondary">Сохранить</SubmitButton>
            </ActionForm>
          </Card>
          {user.role === "owner" && (
            <Card>
              <CardHeader title="Дубли клиента" hint="Если один человек записан дважды, влейте дубль в эту карточку: заказы перейдут сюда" />
              <div className="px-4 pb-4 space-y-3">
                {likelyDuplicates.length > 0 && (
                  <ul className="space-y-2">
                    {likelyDuplicates.map((x) => (
                      <li key={x.id} className="flex items-center justify-between gap-3 rounded-[8px] border border-warn/40 bg-warn-soft px-3 py-2 text-sm">
                        <span><b>{x.name}</b> <span className="text-muted num">{x.phone ?? ""}</span><span className="block text-xs text-warn">похоже на дубль</span></span>
                        <ConfirmAction action={mergeCustomersAction} hidden={{ keepId: c.id, duplicateId: x.id }} trigger="Объединить" triggerVariant="secondary" variant="primary"
                          title="Объединить клиентов?" text={`«${x.name}» будет влит в «${c.name}»: все заказы перейдут в эту карточку, дубль удалится. Это нельзя отменить.`} confirmLabel="Объединить" />
                      </li>
                    ))}
                  </ul>
                )}
                {others.length > 0 && (
                  <ConfirmAction action={mergeCustomersAction} hidden={{ keepId: c.id }} trigger="Выбрать другого клиента…" triggerVariant="secondary" triggerSize="md" variant="primary"
                    title="Влить клиента в эту карточку" text={`Выбранный клиент исчезнет, а его заказы перейдут к «${c.name}». Это нельзя отменить.`} confirmLabel="Объединить">
                    <Field label="Кого влить"><Select name="duplicateId" required defaultValue=""><option value="" disabled>Выберите клиента</option>{others.map((x) => <option key={x.id} value={x.id}>{x.name}{x.phone ? ` · ${x.phone}` : ""}</option>)}</Select></Field>
                  </ConfirmAction>
                )}
                {likelyDuplicates.length === 0 && others.length === 0 && <p className="text-sm text-muted">Других клиентов пока нет.</p>}
              </div>
            </Card>
          )}
        </div>
        <Card className="lg:col-span-2">
          <CardHeader title="История заказов" />
          {orders.length === 0 ? <Empty title="Заказов нет" /> : (
            <ul className="divide-y divide-line">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface2/60 transition-colors">
                    <Plate value={o.plate} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm truncate">{o.services}</div>
                      <div className="text-xs text-muted">{formatDateTime(o.received_at, tz)} · №{o.number}{o.employee ? ` · ${o.employee}` : ""}</div>
                    </div>
                    <div className="text-right shrink-0 space-y-1"><StatusBadge status={o.status} /><div className="text-xs num text-muted">{rub(o.total_kop)}</div></div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
