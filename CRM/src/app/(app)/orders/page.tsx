import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { listOrders } from "@/lib/queries";
import { formatDateTime, rub } from "@/lib/format";
import { Button, Card, Empty, Input, LinkButton, PageHeader, cx } from "@/components/ui";
import { StatusBadge } from "@/components/domain";
import { Plate } from "@/components/plate";
import { RowAction } from "@/components/order-actions";
import { AutoRefresh } from "@/components/client-bits";

export const metadata = { title: "Машины и заказы" };

const TABS = [
  { key: "active", label: "Активные" },
  { key: "done", label: "Завершённые" },
  { key: "cancelled", label: "Отменённые" },
  { key: "all", label: "Все" },
];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; s?: string; page?: string }> }) {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const sp = await searchParams;
  const status = TABS.some((t) => t.key === sp.s) ? sp.s! : sp.q ? "all" : "active";
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, hasMore } = listOrders(user, { q: sp.q, status: status === "all" ? undefined : status, limit: 25, offset: (page - 1) * 25 });
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const m = { q: sp.q, s: sp.s, ...over };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/orders?${s}` : "/orders";
  };

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Машины и заказы" actions={<LinkButton href="/orders/new" variant="primary"><Plus className="size-4" aria-hidden />Принять машину</LinkButton>} />

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-4">
        <nav aria-label="Фильтр по статусу" className="flex gap-1 overflow-x-auto no-scrollbar -mx-1 px-1">
          {TABS.map((t) => (
            <Link key={t.key} href={href({ s: t.key, page: undefined })} aria-current={status === t.key ? "page" : undefined}
              className={cx("h-9 px-3 inline-flex items-center rounded-[8px] text-sm whitespace-nowrap transition-colors",
                status === t.key ? "bg-ink text-bg" : "text-muted hover:bg-surface2")}>{t.label}</Link>
          ))}
        </nav>
        <form action="/orders" className="flex gap-2">
          {sp.s && <input type="hidden" name="s" value={sp.s} />}
          <div className="relative flex-1 sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" aria-hidden />
            <Input name="q" defaultValue={sp.q} placeholder="Номер, клиент, телефон" className="pl-9" aria-label="Поиск по номеру, клиенту, телефону" />
          </div>
          <Button type="submit">Найти</Button>
        </form>
      </div>

      <Card>
        {rows.length === 0 ? (
          <Empty title={sp.q ? "Ничего не найдено" : "Заказов нет"} hint={sp.q ? "Проверьте номер или телефон." : "Примите машину, и заказ появится в списке."}
            action={!sp.q && <LinkButton href="/orders/new" variant="primary">Принять машину</LinkButton>} />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>№</th><th>Автомобиль</th><th>Клиент</th><th>Услуги</th><th>Бокс / сотрудник</th><th>Принят</th><th>Статус</th><th className="text-right">Сумма</th><th><span className="sr-only">Действие</span></th></tr></thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id} className="row-enter">
                      <td className="num text-muted"><Link href={`/orders/${o.id}`} className="hover:underline">{o.number}</Link></td>
                      <td><Link href={`/orders/${o.id}`} className="inline-block"><Plate value={o.plate} size="sm" /></Link><div className="text-xs text-muted">{o.brand} {o.model}{o.color ? `, ${o.color}` : ""}</div></td>
                      <td>{o.customer_name ?? <span className="text-muted">—</span>}<div className="text-xs text-muted num">{o.phone}</div></td>
                      <td className="max-w-56 truncate text-muted">{o.services}</td>
                      <td>{o.bay_name ?? "—"}<div className="text-xs text-muted">{o.employee_name ?? "не назначен"}</div></td>
                      <td className="num text-muted whitespace-nowrap">{formatDateTime(o.received_at, tz)}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td className="text-right num font-medium">{rub(o.total_kop)}</td>
                      <td className="text-right whitespace-nowrap"><RowAction o={o} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden divide-y divide-line">
              {rows.map((o) => (
                <li key={o.id} className="row-enter">
                  <Link href={`/orders/${o.id}`} className="block px-4 py-3 active:bg-surface2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Plate value={o.plate} size="md" />
                        <div className="text-sm text-muted">{o.brand} {o.model}</div>
                      </div>
                      <StatusBadge status={o.status} />
                    </div>
                    <div className="text-sm text-muted mt-1 truncate">{o.services}</div>
                    <div className="mt-1.5 flex justify-between text-xs text-muted">
                      <span>{o.bay_name ?? "Без бокса"} · {o.employee_name ?? "не назначен"}</span>
                      <span className="num font-medium text-ink">{rub(o.total_kop)}</span>
                    </div>
                  </Link>
                  {(o.status === "waiting" || o.status === "in_progress") && <div className="px-4 pb-3 -mt-1 flex justify-end"><RowAction o={o} /></div>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {(page > 1 || hasMore) && (
        <div className="mt-4 flex justify-between">
          {page > 1 ? <LinkButton href={href({ page: String(page - 1) })}>Назад</LinkButton> : <span />}
          {hasMore && <LinkButton href={href({ page: String(page + 1) })}>Далее</LinkButton>}
        </div>
      )}
    </>
  );
}
