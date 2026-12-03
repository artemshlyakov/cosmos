import Link from "next/link";
import { Search } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { all } from "@/lib/db";
import { orderScope } from "@/lib/queries";
import { formatDate, normalizePlate, rub } from "@/lib/format";
import { Button, Card, Empty, Input, PageHeader, Stat } from "@/components/ui";
import { Plate } from "@/components/plate";

export const metadata = { title: "Клиенты" };

type Row = { id: number; name: string; phone: string | null; visits: number; done: number; spent: number; last: string | null; plates: string | null };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requireUser(["owner", "admin"]);
  const tz = getTimezone(user.orgId);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sc = orderScope(user, "o");
  const q = (sp.q ?? "").trim();

  const where = ["c.org_id = ?"];
  const params: (string | number)[] = [user.orgId];
  if (q) {
    where.push("(lower(c.name) LIKE ? OR c.phone LIKE ? OR EXISTS (SELECT 1 FROM orders x WHERE x.customer_id = c.id AND x.plate LIKE ?))");
    params.push(`%${q.toLowerCase()}%`, `%${q.replace(/[^\d+]/g, "") || "—"}%`, `%${normalizePlate(q)}%`);
  }
  const rows = all<Row>(
    `SELECT c.id, c.name, c.phone, COUNT(o.id) AS visits,
            SUM(CASE WHEN o.status = 'done' THEN 1 ELSE 0 END) AS done,
            COALESCE(SUM(CASE WHEN o.status = 'done' THEN o.total_kop ELSE 0 END), 0) AS spent,
            MAX(o.received_at) AS last, group_concat(DISTINCT o.plate) AS plates
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND ${sc.sql}
      WHERE ${where.join(" AND ")}
      GROUP BY c.id ${user.role === "owner" ? "" : "HAVING COUNT(o.id) > 0"}
      ORDER BY last DESC, c.name COLLATE NOCASE LIMIT ? OFFSET ?`,
    ...sc.params, ...params, 31, (page - 1) * 30,
  );
  const list = rows.slice(0, 30);
  const totals = all<{ c: number; s: number }>(
    `SELECT COUNT(DISTINCT c.id) AS c, COALESCE(SUM(CASE WHEN o.status = 'done' THEN o.total_kop ELSE 0 END),0) AS s
       FROM customers c JOIN orders o ON o.customer_id = c.id AND ${sc.sql} WHERE c.org_id = ?`, ...sc.params, user.orgId)[0];
  const href = (p: number) => `/customers?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Клиенты" subtitle="Все, кто к нам заезжал: машины, визиты и сумма заказов" />
      <div className="grid grid-cols-2 gap-3 mb-4 max-w-md">
        <Stat label="Клиентов" value={totals.c} />
        <Stat label="Принесли выручки" value={rub(totals.s)} />
      </div>

      <form action="/customers" className="flex gap-2 mb-4 max-w-xl">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Имя, телефон или госномер" className="pl-9" aria-label="Поиск клиента" />
        </div>
        <Button type="submit">Найти</Button>
      </form>

      <Card>
        {list.length === 0 ? <Empty title={q ? "Никого не нашли" : "Клиентов пока нет"} hint={q ? "Проверьте имя, телефон или номер." : "Клиенты появляются автоматически при приёме машины."} /> : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Клиент</th><th>Телефон</th><th>Автомобили</th><th className="text-right">Визитов</th><th className="text-right">Сумма</th><th>Последний визит</th></tr></thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id} className="row-enter">
                      <td className="font-medium"><Link href={`/customers/${c.id}`} className="hover:underline">{c.name}</Link></td>
                      <td className="num text-muted">{c.phone ?? "—"}</td>
                      <td><div className="flex flex-wrap gap-1.5">{(c.plates ?? "").split(",").filter(Boolean).slice(0, 3).map((p) => <Plate key={p} value={p} size="sm" />)}</div></td>
                      <td className="text-right num">{c.visits}</td>
                      <td className="text-right num font-medium">{rub(c.spent)}</td>
                      <td className="num text-muted whitespace-nowrap">{formatDate(c.last, tz)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden divide-y divide-line">
              {list.map((c) => (
                <li key={c.id}>
                  <Link href={`/customers/${c.id}`} className="block px-4 py-3 active:bg-surface2">
                    <div className="flex justify-between gap-2"><span className="font-semibold">{c.name}</span><span className="num font-medium">{rub(c.spent)}</span></div>
                    <div className="text-xs text-muted num">{c.phone ?? "без телефона"} · визитов: {c.visits}</div>
                    <div className="flex flex-wrap gap-1.5 mt-2">{(c.plates ?? "").split(",").filter(Boolean).slice(0, 3).map((p) => <Plate key={p} value={p} size="sm" />)}</div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      {(page > 1 || rows.length > 30) && (
        <div className="mt-4 flex justify-between">
          {page > 1 ? <Link href={href(page - 1)} className="text-accent hover:underline">← Назад</Link> : <span />}
          {rows.length > 30 && <Link href={href(page + 1)} className="text-accent hover:underline">Далее →</Link>}
        </div>
      )}
    </>
  );
}
