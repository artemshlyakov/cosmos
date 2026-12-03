import Link from "next/link";
import { CarFront, CalendarPlus, UserPlus, Wallet, Receipt, Warehouse } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { dashboard, bayState } from "@/lib/queries";
import { get } from "@/lib/db";
import { rub, formatTime } from "@/lib/format";
import { Badge, Card, CardHeader, Empty, LinkButton, PageHeader, Notice, Stat } from "@/components/ui";
import { AnimatedNumber, AutoRefresh, Elapsed, ProgressTimer } from "@/components/client-bits";
import { RowAction } from "@/components/order-actions";
import { RevenueChart } from "@/components/charts";
import { BayCard, StatusBadge } from "@/components/domain";
import { Plate } from "@/components/plate";

export const metadata = { title: "Обзор" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const d = dashboard(user, tz);
  const sp = await searchParams;

  const total = d.bays.length;
  const busy = d.bays.filter((b) => bayState(b) === "busy").length;
  const maint = d.bays.filter((b) => bayState(b) === "maintenance").length;
  const free = total - busy - maint;
  const isStaff = user.role !== "worker";
  // подсказка «с чего начать»: показывается владельцу и администратору, пока не настроены справочники
  const count = (t: string) => get<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t} WHERE org_id = ?${t === "services" || t === "bays" || t === "employees" ? " AND active = 1" : ""}`, user.orgId)!.c;
  const steps = isStaff ? [
    { done: count("services") > 0, text: "Добавьте услуги и цены", href: "/services" },
    { done: count("bays") > 0, text: "Добавьте боксы", href: "/settings#bays" },
    { done: count("employees") > 0, text: "Добавьте сотрудников", href: "/employees/new" },
    { done: d.onShift.length > 0, text: "Откройте смену", href: "/shifts" },
  ] : [];
  const nextStep = steps.find((s) => !s.done);
  // вчерашняя выручка для ориентира (день ещё не закончен, поэтому без процентов)
  const yRev = Math.round((d.series.at(-2)?.revenue ?? 0) * 100);
  const vsYesterday = yRev > 0 ? <span> · вчера {rub(yRev)}</span> : null;
  const myShift = user.employeeId ? d.onShift.find((s) => s.employee_id === user.employeeId) : undefined;

  return (
    <>
      <AutoRefresh />
      <PageHeader
        title="Обзор"
        subtitle={user.role === "worker" ? "Ваши заказы и смена за сегодня" : "Ситуация на мойке за сегодня"}
        actions={
          <>
            <LinkButton href="/orders/new" variant="primary"><CarFront className="size-4" aria-hidden />Принять машину</LinkButton>
            <LinkButton href="/shifts"><CalendarPlus className="size-4" aria-hidden />{myShift ? "Смены" : "Открыть смену"}</LinkButton>
            {user.role !== "worker" && <LinkButton href="/employees/new"><UserPlus className="size-4" aria-hidden />Добавить сотрудника</LinkButton>}
          </>
        }
      />
      {nextStep && (
        <div className="mb-4 rounded-[10px] border border-accent/40 bg-accent-soft px-4 py-3">
          <div className="font-medium text-accent">С чего начать</div>
          <ol className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {steps.map((s, i) => (
              <li key={s.href} className={s.done ? "text-muted line-through" : ""}>
                {s.done ? <span>{i + 1}. {s.text}</span> : <Link href={s.href} className={s === nextStep ? "font-semibold text-accent underline underline-offset-2" : "text-ink hover:underline"}>{i + 1}. {s.text}</Link>}
              </li>
            ))}
          </ol>
        </div>
      )}
      {sp.denied && <div className="mb-4"><Notice tone="warn">Этот раздел недоступен для вашей роли.</Notice></div>}

      {/* на телефоне «Сейчас в работе» выше показателей: это главное, чем пользуются в течение смены */}
      <div className="flex flex-col">
      <div className="order-2 lg:order-1 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Выручка за день" icon={<Wallet />} value={<AnimatedNumber value={d.revenue} kind="money" />} hint={<>Завершено заказов: {d.doneCount}{vsYesterday}</>} />
        <Stat label="Машин за день" icon={<CarFront />} value={<AnimatedNumber value={d.received} />} hint={`Активных заказов: ${d.active}`} />
        <Stat label="Средний чек" icon={<Receipt />} value={d.doneCount ? <AnimatedNumber value={d.avg} kind="money" /> : "—"} hint="По завершённым за день" />
        <Stat label="Боксы" icon={<Warehouse />} tone={busy === total && total > 0 ? "warn" : "ok"} value={<span>{busy}<span className="text-muted font-normal"> / {total}</span></span>}
          hint={`Свободно: ${free}${maint ? `, обслуживание: ${maint}` : ""}`} />
      </div>

      <Card className="order-1 lg:order-2 mb-4 lg:mb-0 lg:mt-4">
        <CardHeader title="Сейчас в работе" hint={d.working.length ? `Активных заказов: ${d.working.length}` : undefined}
          action={<LinkButton href="/orders/new" variant="primary" size="sm" className="max-sm:hidden"><CarFront className="size-4" aria-hidden />Принять машину</LinkButton>} />
        {d.working.length === 0 ? (
          <Empty title="Сейчас нет активных заказов" hint="Примите машину — и она появится здесь с таймером и кнопкой «Готово»." icon={CarFront} />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {d.working.map((o) => (
              <li key={o.id} className="px-4 py-3 grid gap-x-4 gap-y-2.5 items-center sm:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_auto] row-enter">
                <Link href={`/orders/${o.id}`} className="justify-self-start"><Plate value={o.plate} size="md" /></Link>
                <Link href={`/orders/${o.id}`} className="min-w-0 block">
                  <div className="text-sm font-medium truncate">{o.brand} {o.model}{o.color ? `, ${o.color}` : ""}</div>
                  <div className="text-xs text-muted truncate">{o.services}</div>
                  <div className="text-xs text-muted truncate">{o.bay_name ?? "Бокс не назначен"} · {o.employee_name ?? "не назначен"}</div>
                </Link>
                <div className="min-w-0">
                  {o.status === "in_progress" && o.started_at
                    ? <ProgressTimer since={o.started_at} normMinutes={o.norm_minutes} />
                    : <div className="flex items-center gap-2"><StatusBadge status={o.status} /><span className="text-xs text-muted">ждёт с {formatTime(o.received_at, tz)}</span></div>}
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <span className="num font-semibold">{rub(o.total_kop)}</span>
                  <RowAction o={o} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="order-3 mt-4 grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3">
          <CardHeader title="Выручка за 14 дней" hint="Только завершённые заказы, без вычета расходов" />
          <div className="px-2 pb-3"><RevenueChart data={d.series} /></div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Последние заказы" action={<Link href="/orders" className="text-sm text-accent hover:underline">Все</Link>} />
          {d.recent.length === 0 ? (
            <Empty title="Заказов пока нет" hint="Примите первую машину, и она появится здесь." />
          ) : (
            <ul>
              {d.recent.map((o) => (
                <li key={o.id} className="border-t border-line first:border-t-0 row-enter">
                  <Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface2/60 transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap"><Plate value={o.plate} size="sm" /><span className="text-sm text-muted">{o.brand} {o.model}</span></div>
                      <div className="text-xs text-muted truncate">{o.services}</div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <StatusBadge status={o.status} />
                      <div className="text-xs text-muted num">{rub(o.total_kop)}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="order-4 mt-4 grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3">
          <CardHeader title="Состояние боксов" action={<Link href="/bays" className="text-sm text-accent hover:underline">Подробнее</Link>} />
          <div className="px-4 pb-4">
            {d.bays.length === 0 ? (
              <Empty title="Боксы не настроены" hint="Добавьте боксы в разделе «Настройки»." />
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">{d.bays.map((b) => <BayCard key={b.id} bay={b} tz={tz} compact />)}</div>
            )}
          </div>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader title="Сотрудники на смене" />
            {d.onShift.length === 0 ? (
              <Empty title="Никто не на смене" hint="Откройте смену, чтобы принимать и выполнять заказы." />
            ) : (
              <ul className="pb-2">
                {d.onShift.map((s) => (
                  <li key={s.shift_id} className="flex items-center justify-between px-4 py-2 text-sm">
                    <span className="font-medium">{s.full_name}</span>
                    <span className="text-xs text-muted">с {formatTime(s.started_at, tz)} · <Elapsed since={s.started_at} />{s.bay_name ? ` · ${s.bay_name}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted">{isStaff ? "Начислено сотрудникам за день" : "Ваши начисления за день"}</div>
                <div className="text-xl font-semibold num mt-0.5"><AnimatedNumber value={d.accrual} kind="money" /></div>
              </div>
              <Badge tone="neutral">Начислено, не выплачено</Badge>
            </div>
          </Card>
        </div>
      </div>
      </div>
    </>
  );
}
