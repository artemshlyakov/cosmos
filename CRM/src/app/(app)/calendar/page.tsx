import Link from "next/link";
import { CarFront, ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { dayDetail, monthOverview } from "@/lib/calendar";
import { formatDuration, formatTime, localDate, rub } from "@/lib/format";
import { Card, CardHeader, Empty, PageHeader, cx } from "@/components/ui";
import { Plate } from "@/components/plate";

export const metadata = { title: "Календарь" };

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const short = (n: number) => (n >= 100000 ? `${Math.round(n / 10000) / 10}к`.replace(".", ",") : String(Math.round(n / 100)));

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; day?: string }> }) {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const sp = await searchParams;
  const today = localDate(new Date(), tz);
  const validDay = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : undefined;
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : (validDay ?? today).slice(0, 7);
  const day = validDay && validDay.startsWith(month) ? validDay : month === today.slice(0, 7) ? today : `${month}-01`;

  const [y, m] = month.split("-").map(Number);
  const prevMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;

  const { days } = monthOverview(user, tz, month);
  const detail = dayDetail(user, tz, day);

  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => new Date(Date.UTC(y, m - 1, 1 - offset + i)));
  const monthTotal = [...days.values()].reduce((a, d) => ({ o: a.o + d.orders, r: a.r + d.revenue, c: a.c + d.accrued }), { o: 0, r: 0, c: 0 });
  const dayLabel = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  const dayTotal = detail.reduce((a, e) => ({ earned: a.earned + e.earned, cars: a.cars + e.orders.length, paid: a.paid + e.paid }), { earned: 0, cars: 0, paid: 0 });

  return (
    <>
      <PageHeader title="Календарь" subtitle="Выберите день: кто работал, что мыл и сколько заработал" />
      <div className="grid lg:grid-cols-5 gap-4 items-start">
        <Card className="lg:col-span-3 p-3">
          <div className="flex items-center justify-between mb-2">
            <Link href={`/calendar?month=${prevMonth}`} aria-label="Предыдущий месяц" className="size-10 grid place-items-center rounded-[8px] text-muted hover:bg-surface2 hover:text-ink transition-colors"><ChevronLeft className="size-5" aria-hidden /></Link>
            <div className="font-semibold">{MONTHS[m - 1]} {y}</div>
            <Link href={`/calendar?month=${nextMonth}`} aria-label="Следующий месяц" className="size-10 grid place-items-center rounded-[8px] text-muted hover:bg-surface2 hover:text-ink transition-colors"><ChevronRight className="size-5" aria-hidden /></Link>
          </div>
          <div className="grid grid-cols-7 text-center text-xs text-muted mb-1">
            {WEEKDAYS.map((w, i) => <div key={w} className={cx("py-1", i > 4 && "text-bad/70")}>{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((c) => {
              const key = c.toISOString().slice(0, 10);
              const inMonth = key.startsWith(month);
              const d = days.get(key);
              const sel = key === day;
              return inMonth ? (
                <Link key={key} href={`/calendar?month=${month}&day=${key}`} aria-label={`${key}${d ? `: заказов ${d.orders}` : ""}`} aria-current={sel ? "date" : undefined}
                  className={cx("min-h-14 rounded-[8px] border px-1 py-1 flex flex-col items-center justify-between text-center transition-colors",
                    sel ? "border-accent bg-accent text-onaccent" : "border-line hover:bg-surface2",
                    !sel && key === today && "ring-1 ring-inset ring-bright")}>
                  <span className="text-sm font-semibold num">{Number(key.slice(8))}</span>
                  {d && d.orders > 0 ? (
                    <span className="leading-tight">
                      <span className={cx("flex items-center justify-center gap-0.5 text-xs num font-semibold", sel ? "text-onaccent" : "text-accent")}><CarFront className="size-3" aria-hidden />{d.orders}</span>
                      <span className={cx("block text-[10px] num", sel ? "text-onaccent/80" : "text-muted")}>{short(d.revenue)}</span>
                    </span>
                  ) : <span className="text-[10px] opacity-0">·</span>}
                </Link>
              ) : <div key={key} className="min-h-14" aria-hidden />;
            })}
          </div>
          <dl className="mt-3 pt-3 border-t border-line space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Машин за месяц</dt><dd className="font-semibold num">{monthTotal.o}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Выручка (в днях — тыс. ₽)</dt><dd className="font-semibold num">{rub(monthTotal.r)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Начислено сотрудникам</dt><dd className="font-semibold num">{rub(monthTotal.c)}</dd></div>
          </dl>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader title={dayLabel} hint={day === today ? "Сегодня" : undefined} />
            <div className="px-4 pb-4 grid grid-cols-3 gap-3 text-sm">
              <div><div className="text-xs text-muted">Помыто машин</div><div className="text-xl font-semibold num">{dayTotal.cars}</div></div>
              <div><div className="text-xs text-muted">Начислено</div><div className="text-xl font-semibold num">{rub(dayTotal.earned)}</div></div>
              <div><div className="text-xs text-muted">Выплачено</div><div className="text-xl font-semibold num">{rub(dayTotal.paid)}</div></div>
            </div>
          </Card>

          {detail.length === 0 ? (
            <Card><Empty title="В этот день ничего не было" hint="Нет смен, завершённых заказов и начислений." /></Card>
          ) : detail.map((e) => (
            <Card key={e.id}>
              <div className="flex items-start justify-between gap-3 px-4 pt-4">
                <div>
                  <h3 className="font-semibold text-[15px]">{e.name}</h3>
                  <p className="text-xs text-muted mt-0.5">
                    {e.shifts.length === 0 ? "Смены в этот день нет" : e.shifts.map((s) =>
                      `${formatTime(s.started_at, tz)}–${s.ended_at ? formatTime(s.ended_at, tz) : "идёт"}${s.ended_at ? ` (${formatDuration((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 60000)})` : ""}`).join(", ")}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-muted">Заработал</div>
                  <div className="text-lg font-semibold num">{rub(e.earned)}</div>
                  {e.paid > 0 && <div className="text-xs text-ok num">выплачено {rub(e.paid)}</div>}
                </div>
              </div>
              {e.orders.length > 0 ? (
                <ul className="mt-3 divide-y divide-line border-t border-line">
                  {e.orders.map((o) => (
                    <li key={o.id}>
                      <Link href={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface2/60 transition-colors">
                        <Plate value={o.plate} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm truncate">{o.brand} {o.model}</div>
                          <div className="text-xs text-muted truncate">{o.services}</div>
                        </div>
                        <div className="text-right shrink-0 text-sm num">
                          <div>{rub(o.total_kop)}</div>
                          <div className="text-xs text-muted">ему {rub(o.earned)}</div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-4 py-3 text-sm text-muted">Завершённых заказов нет.</p>}
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}

