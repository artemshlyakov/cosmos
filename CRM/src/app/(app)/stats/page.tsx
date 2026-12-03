import Link from "next/link";
import { requireUser, getTimezone, visibleDepartments } from "@/lib/auth";
import { comparisonTable, computeStats } from "@/lib/stats";
import { listEmployees, listServices } from "@/lib/queries";
import { addDays, formatDuration, localDate, rub } from "@/lib/format";
import { Button, Card, CardHeader, Empty, Field, Notice, PageHeader, Select, cx } from "@/components/ui";
import { DatePicker } from "@/components/date-picker";
import { ColumnChart, OrdersChart, RankChart, RevenueChart } from "@/components/charts";

export const metadata = { title: "Статистика" };

type SP = { preset?: string; from?: string; to?: string; employee?: string; dept?: string; service?: string };
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const PRESETS: [string, string][] = [["today", "Сегодня"], ["yesterday", "Вчера"], ["week", "7 дней"], ["d30", "30 дней"], ["month", "Месяц"], ["prevmonth", "Прошлый месяц"], ["year", "Год"], ["all", "Всё время"]];

function Delta({ cur, prev }: { cur: number; prev: number | undefined }) {
  if (prev === undefined) return null;
  if (prev === 0) return <span className="text-xs text-muted">{cur > 0 ? "раньше не было" : "без изменений"}</span>;
  const p = Math.round(((cur - prev) / prev) * 100);
  return <span className={cx("text-xs num font-medium", p > 0 ? "text-ok" : p < 0 ? "text-bad" : "text-muted")}>{p > 0 ? "▲" : p < 0 ? "▼" : "•"} {Math.abs(p)}% к прошлому периоду</span>;
}

function Kpi({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight num">{value}</div>
      {sub && <div className="mt-0.5 min-h-4">{sub}</div>}
    </div>
  );
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser(["owner", "admin"]);
  const tz = getTimezone(user.orgId);
  const sp = await searchParams;
  const today = localDate(new Date(), tz);

  let from = today, to = today, preset = sp.preset;
  const monthStart = today.slice(0, 8) + "01";
  if (preset === "today") { /* сутки уже выставлены */ }
  else if (preset === "yesterday") { from = to = addDays(today, -1); }
  else if (preset === "week") from = addDays(today, -6);
  else if (preset === "d30") from = addDays(today, -29);
  else if (preset === "month") from = monthStart;
  else if (preset === "prevmonth") { to = addDays(monthStart, -1); from = to.slice(0, 8) + "01"; }
  else if (preset === "year") from = today.slice(0, 4) + "-01-01";
  else if (preset === "all") from = "2000-01-01";
  else if (isDate(sp.from) && isDate(sp.to)) { from = sp.from!; to = sp.to!; preset = "range"; if (from > to) [from, to] = [to, from]; }
  else { preset = "week"; from = addDays(today, -6); }
  if (addDays(from, 1200) < to) from = addDays(to, -1200);

  const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
  const stats = computeStats(user, tz, { from, to, employeeId: num(sp.employee), departmentId: num(sp.dept), serviceId: num(sp.service) });
  const compare = comparisonTable(user, tz);
  const emps = listEmployees(user);
  const services = listServices(user.orgId, false);
  const depts = visibleDepartments(user);
  const filtered = !!(sp.employee || sp.dept || sp.service);

  const keep = new URLSearchParams(); for (const k of ["employee", "dept", "service"] as const) if (sp[k]) keep.set(k, sp[k]!);
  const link = (p: string) => { const q = new URLSearchParams(keep); q.set("preset", p); return `/stats?${q}`; };
  const series = stats.series.length > 90 ? stats.series.filter((_, i) => i % Math.ceil(stats.series.length / 90) === 0) : stats.series;
  const fmtD = (d: string) => d.split("-").reverse().join(".");

  return (
    <>
      <PageHeader title="Статистика" subtitle={`${fmtD(from)} — ${fmtD(to)} · учитываются завершённые заказы`} />

      <Card className="p-4 mb-4">
        <div className="flex flex-wrap gap-1 mb-4">
          {PRESETS.map(([k, l]) => (
            <Link key={k} href={link(k)} aria-current={preset === k ? "page" : undefined}
              className={cx("h-9 px-3 inline-flex items-center rounded-[8px] text-sm transition-colors whitespace-nowrap", preset === k ? "bg-ink text-bg" : "text-muted hover:bg-surface2")}>{l}</Link>
          ))}
        </div>
        <form action="/stats" className="grid grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <Field label="С"><DatePicker name="from" defaultValue={from} aria-label="Начало периода" /></Field>
          <Field label="По"><DatePicker name="to" defaultValue={to} aria-label="Конец периода" /></Field>
          <Field label="Сотрудник"><Select name="employee" defaultValue={sp.employee ?? ""}><option value="">Все</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</Select></Field>
          {depts.length > 1 && <Field label="Подразделение"><Select name="dept" defaultValue={sp.dept ?? ""}><option value="">Все</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>}
          <Field label="Услуга"><Select name="service" defaultValue={sp.service ?? ""}><option value="">Все</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
          <Button type="submit" variant="primary">Применить</Button>
        </form>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Выполнено заказов" value={stats.count} sub={<Delta cur={stats.count} prev={stats.prev?.orders} />} />
        <Kpi label="Выручка" value={rub(stats.revenue)} sub={<Delta cur={stats.revenue} prev={stats.prev?.revenue} />} />
        <Kpi label="Средний чек" value={stats.count ? rub(stats.avg) : "—"} sub={<Delta cur={stats.avg} prev={stats.prev?.avg} />} />
        <Kpi label="Начислено / выплачено" value={<span className="text-lg">{rub(stats.totalAccrued)} <span className="text-muted">/</span> {rub(stats.totalPaid)}</span>} sub={<span className="text-xs text-muted">зарплата за период</span>} />
        <Kpi label="В среднем за день" value={rub(Math.round(stats.revenue / Math.max(1, stats.days)))} sub={<span className="text-xs text-muted">{(stats.count / Math.max(1, stats.days)).toFixed(1).replace(".", ",")} машин в день</span>} />
        <Kpi label="Среднее время мойки" value={stats.timedCount ? formatDuration(stats.avgMinutes) : "—"} sub={stats.timedCount ? <span className="text-xs text-muted">в норматив уложились {Math.round((stats.withinNorm / stats.timedCount) * 100)}%</span> : undefined} />
        <Kpi label="Клиентов" value={stats.customers} sub={<span className="text-xs text-muted">вернулись повторно: {stats.returning}</span>} />
        <Kpi label="Отменено заказов" value={stats.cancelled} />
        {stats.profit !== null && stats.expenses !== null && (
          <>
            <Kpi label="Расходы" value={rub(stats.expenses)} sub={<Link href="/expenses" className="text-xs text-accent hover:underline">открыть расходы</Link>} />
            <Kpi label="Прибыль" value={<span className={stats.profit < 0 ? "text-bad" : "text-ok"}>{rub(stats.profit)}</span>} sub={<span className="text-xs text-muted">выручка − зарплата − расходы</span>} />
          </>
        )}
      </div>
      <div className="mt-3"><Notice>
        {stats.profit !== null ? <>Прибыль = выручка − начисленная зарплата − расходы за период. Расходы вносятся на странице «Расходы». {sp.dept && "Общие расходы без подразделения в расчёт по подразделению не входят. "}</> : <>Показана выручка, а не прибыль: расходы видит только владелец. Выручка за вычетом начисленной зарплаты: <b className="num">{rub(stats.revenue - stats.totalAccrued)}</b>. </>}
        {filtered && " Сравнение с прошлым периодом при включённых фильтрах не считается."}
      </Notice></div>

      <Card className="mt-4">
        <CardHeader title="Сравнение периодов" hint="Считается от сегодняшнего дня, фильтры сотрудника и услуги не применяются" />
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Период</th><th className="text-right">Заказов</th><th className="text-right">Выручка</th><th className="text-right">Средний чек</th><th className="text-right">Отмены</th><th className="text-right">Начислено</th><th className="text-right">Выплачено</th>{user.role === "owner" && <><th className="text-right">Расходы</th><th className="text-right">Прибыль</th></>}</tr></thead>
            <tbody>
              {compare.map((r) => (
                <tr key={r.key}>
                  <td className="font-medium"><Link href={link(r.key)} className="hover:underline">{r.label}</Link></td>
                  <td className="text-right num">{r.orders}</td>
                  <td className="text-right num font-medium">{rub(r.revenue)}</td>
                  <td className="text-right num">{r.orders ? rub(r.avg) : "—"}</td>
                  <td className="text-right num text-muted">{r.cancelled}</td>
                  <td className="text-right num">{rub(r.accrued)}</td>
                  <td className="text-right num">{rub(r.paid)}</td>
                  {user.role === "owner" && <><td className="text-right num">{rub(r.expenses ?? 0)}</td><td className={cx("text-right num font-semibold", (r.profit ?? 0) < 0 ? "text-bad" : "text-ok")}>{rub(r.profit ?? 0)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid lg:grid-cols-2 gap-4">
        <Card><CardHeader title="Выручка по дням" /><div className="px-2 pb-3"><RevenueChart data={series} /></div></Card>
        <Card><CardHeader title="Заказы по дням" /><div className="px-2 pb-3"><OrdersChart data={series.map((d) => ({ date: d.date, orders: d.orders }))} /></div></Card>
        <Card><CardHeader title="По дням недели" hint="Когда заказов больше всего" /><div className="px-2 pb-3"><ColumnChart data={stats.weekdays} unit="заказов" emptyText="Нет заказов за период" /></div></Card>
        <Card><CardHeader title="По часам суток" hint="Во сколько завершаются заказы" /><div className="px-2 pb-3"><ColumnChart data={stats.hours} unit="заказов" emptyText="Нет заказов за период" interval={2} /></div></Card>
      </div>

      <div className="mt-4 grid lg:grid-cols-2 gap-4 items-start">
        <Card>
          <CardHeader title="Услуги" hint="Сколько продано и какую долю выручки дали" />
          {stats.services.length === 0 ? <Empty title="Нет продаж за период" /> : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Услуга</th><th className="text-right">Шт.</th><th className="text-right">Выручка</th><th className="text-right">Доля</th></tr></thead>
                <tbody>
                  {stats.services.map((s) => (
                    <tr key={s.name}><td className="font-medium">{s.name}</td><td className="text-right num">{s.qty}</td><td className="text-right num">{rub(s.revenue)}</td>
                      <td className="text-right num text-muted">{Math.round(s.share * 100)}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Категории услуг" />
            {stats.categories.length === 0 ? <Empty title="Нет данных" /> : (
              <ul className="px-4 pb-4 space-y-3">
                {stats.categories.map((c) => (
                  <li key={c.name}>
                    <div className="flex justify-between text-sm"><span className="font-medium">{c.name}</span><span className="num">{rub(c.revenue)} <span className="text-muted">· {Math.round(c.share * 100)}%</span></span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface2 overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, Math.round(c.share * 100))}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card><CardHeader title="Популярные услуги" /><div className="px-4 pb-4"><RankChart data={stats.popular} unit="шт." emptyText="Нет продаж за период" /></div></Card>
        </div>
      </div>

      <div className="mt-4 grid lg:grid-cols-2 gap-4 items-start">
        <Card>
          <CardHeader title="Загрузка боксов" hint="Часы работы по завершённым заказам" />
          {stats.bayTable.length === 0 ? <Empty title="Нет данных о боксах" /> : (
            <table className="tbl">
              <thead><tr><th>Бокс</th><th className="text-right">Заказов</th><th className="text-right">Часов</th></tr></thead>
              <tbody>{stats.bayTable.map((b) => <tr key={b.name}><td className="font-medium">{b.name}</td><td className="text-right num">{b.orders}</td><td className="text-right num">{b.hours}</td></tr>)}</tbody>
            </table>
          )}
        </Card>
        <Card>
          <CardHeader title="Результаты сотрудников" />
          {stats.byEmp.length === 0 ? <Empty title="Нет данных за период" /> : (
            <>
            <div className="hidden md:block overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Сотрудник</th><th className="text-right">Смен</th><th className="text-right">Часов</th><th className="text-right">Заказов</th><th className="text-right">Выручка</th><th className="text-right">Ср. чек</th><th className="text-right">Начислено</th><th className="text-right">Выплачено</th></tr></thead>
                <tbody>
                  {stats.byEmp.map((e) => (
                    <tr key={e.id}>
                      <td className="font-medium whitespace-nowrap">{e.name}</td><td className="text-right num">{e.shifts}</td><td className="text-right num">{e.hours}</td>
                      <td className="text-right num">{e.orders}</td><td className="text-right num">{rub(e.revenue)}</td><td className="text-right num">{e.orders ? rub(e.avg) : "—"}</td>
                      <td className="text-right num">{rub(e.accrued)}</td><td className="text-right num">{rub(e.paid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden divide-y divide-line">
              {stats.byEmp.map((e) => (
                <li key={e.id} className="p-4">
                  <div className="flex items-start justify-between gap-3"><span className="font-semibold">{e.name}</span><span className="num font-semibold">{rub(e.revenue)}</span></div>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                    <div><dt className="text-xs text-muted">Заказов</dt><dd className="num">{e.orders}</dd></div>
                    <div><dt className="text-xs text-muted">Смен · часов</dt><dd className="num">{e.shifts} · {e.hours}</dd></div>
                    <div><dt className="text-xs text-muted">Ср. чек</dt><dd className="num">{e.orders ? rub(e.avg) : "—"}</dd></div>
                    <div><dt className="text-xs text-muted">Начислено</dt><dd className="num">{rub(e.accrued)}</dd></div>
                    <div><dt className="text-xs text-muted">Выплачено</dt><dd className="num">{rub(e.paid)}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
