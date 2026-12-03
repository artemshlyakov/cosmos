import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Play, CheckCircle2, Trash2 } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { UserError, loadOrderFor, type OrderRow } from "@/lib/orders";
import { listBays, listEmployees, listServices } from "@/lib/queries";
import { PHOTO_CATEGORY_LABEL, formatDateTime, formatDuration, rub, type PhotoCategory } from "@/lib/format";
import { ActionForm, ConfirmAction, QuickAction, SubmitButton } from "@/components/action-form";
import { Card, CardHeader, Empty, Field, Input, Notice, Select, Badge } from "@/components/ui";
import { PhotoPicker, Elapsed } from "@/components/client-bits";
import { StatusBadge } from "@/components/domain";
import { Plate } from "@/components/plate";
import {
  addItemAction, cancelOrderAction, completeOrderAction, deletePhotoAction, reassignAction, removeItemAction, reopenOrderAction, startOrderAction, updateOrderInfoAction, uploadPhotosAction,
} from "@/app/actions/orders";

export const metadata = { title: "Заказ" };

const EVENT_LABEL: Record<string, string> = {
  edited: "Исправлены данные", reopened: "Возвращён", created: "Принят", started: "Начата работа", done: "Завершён", cancelled: "Отменён", item_added: "Добавлена услуга",
  item_removed: "Удалена услуга", reassigned: "Изменено назначение", photos_added: "Добавлены фото", photo_deleted: "Удалено фото",
};

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photoError?: string; startError?: string }> }) {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const { id } = await params;
  const sp = await searchParams;
  let o: OrderRow;
  try {
    o = loadOrderFor(user, Number(id));
  } catch (e) {
    if (e instanceof UserError) notFound();
    throw e;
  }

  const items = all<{ id: number; name: string; price_kop: number; qty: number; norm_minutes: number }>(
    "SELECT id, name, price_kop, qty, norm_minutes FROM order_items WHERE order_id = ? ORDER BY id", o.id,
  );
  const photos = all<{ id: number; category: PhotoCategory; original_name: string | null; created_at: string }>(
    "SELECT id, category, original_name, created_at FROM order_photos WHERE order_id = ? ORDER BY id", o.id,
  );
  const events = all<{ id: number; kind: string; detail: string | null; created_at: string; who: string | null }>(
    `SELECT ev.id, ev.kind, ev.detail, ev.created_at, p.full_name AS who FROM order_events ev
       LEFT JOIN profiles p ON p.id = ev.profile_id WHERE ev.order_id = ? ORDER BY ev.id`, o.id,
  );
  const customer = o.customer_id ? get<{ name: string; phone: string | null }>("SELECT name, phone FROM customers WHERE id = ?", o.customer_id) : undefined;
  const bay = o.bay_id ? get<{ name: string }>("SELECT name FROM bays WHERE id = ?", o.bay_id) : undefined;
  const emp = o.employee_id ? get<{ full_name: string }>("SELECT full_name FROM employees WHERE id = ?", o.employee_id) : undefined;
  const accrual = o.status === "done"
    ? all<{ amount_kop: number; basis: string; full_name: string }>(
        "SELECT pe.amount_kop, pe.basis, e.full_name FROM payroll_entries pe JOIN employees e ON e.id = pe.employee_id WHERE pe.order_id = ?", o.id)
    : [];

  const active = o.status === "waiting" || o.status === "in_progress";
  const norm = items.reduce((s, i) => s + i.norm_minutes * i.qty, 0);
  const spent = o.started_at && o.finished_at ? (new Date(o.finished_at).getTime() - new Date(o.started_at).getTime()) / 60000 : null;
  const canManage = user.role !== "worker";

  const freeBays = listBays(user).filter((b) => b.department_id === o.department_id && !b.maintenance && (!b.order_id || b.order_id === o.id));
  const employees = canManage ? listEmployees(user, true).filter((e) => e.department_id === o.department_id) : [];
  const services = active ? listServices(user.orgId) : [];

  return (
    <>
      <Link href="/orders" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink mb-3"><ArrowLeft className="size-4" aria-hidden />Все заказы</Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="m-0"><Plate value={o.plate} size="lg" /></h1>
            <StatusBadge status={o.status} />
          </div>
          <p className="text-sm text-muted mt-1">Заказ №{o.number} · {o.brand} {o.model}{o.color ? `, ${o.color}` : ""}</p>
        </div>
        {active && (
          <div className="flex flex-wrap items-start gap-2">
            {o.status === "waiting" && (o.bay_id ? (
              <QuickAction action={startOrderAction} hidden={{ orderId: o.id }} size="lg"><Play className="size-4" aria-hidden />Начать работу</QuickAction>
            ) : (
              <ActionForm action={startOrderAction} className="flex gap-2">
                <input type="hidden" name="orderId" value={o.id} />
                <Select name="bayId" required aria-label="Бокс" defaultValue="" className="w-40">
                  <option value="" disabled>Выберите бокс</option>
                  {freeBays.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
                <SubmitButton><Play className="size-4" aria-hidden />Начать</SubmitButton>
              </ActionForm>
            ))}
            {o.status === "in_progress" && (
              <ConfirmAction action={completeOrderAction} hidden={{ orderId: o.id }} trigger={<><CheckCircle2 className="size-4" aria-hidden />Завершить</>}
                triggerVariant="primary" triggerSize="md" variant="primary" title="Завершить заказ?"
                text={`Итог ${rub(o.total_kop)} будет зафиксирован, исполнителю рассчитаются начисления. Загрузите фото «после» заранее, если нужно.`} confirmLabel="Завершить" />
            )}
            <ConfirmAction action={cancelOrderAction} hidden={{ orderId: o.id }} trigger="Отменить" triggerVariant="secondary" triggerSize="md"
              title="Отменить заказ?" text="Бокс освободится. Действие нельзя отменить." confirmLabel="Отменить заказ">
              <Field label="Причина"><Input name="reason" maxLength={300} placeholder="Например, клиент уехал" /></Field>
            </ConfirmAction>
          </div>
        )}
      </div>

      {!active && canManage && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[10px] border border-line bg-surface px-4 py-3">
          <p className="text-sm text-muted flex-1 min-w-48">{o.status === "done" ? "Закрыли по ошибке? Верните заказ в работу: начисление исполнителю отменится, а после повторного завершения рассчитается заново." : "Отменили по ошибке? Верните заказ в ожидание."}</p>
          <ConfirmAction action={reopenOrderAction} hidden={{ orderId: o.id }} trigger={o.status === "done" ? "Вернуть в работу" : "Вернуть в ожидание"} triggerVariant="secondary" triggerSize="md" variant="primary"
            title={o.status === "done" ? "Вернуть заказ в работу?" : "Вернуть заказ в ожидание?"}
            text={o.status === "done" ? "Начисление по этому заказу будет сторнировано (останется в истории), заказ снова станет «В работе»." : "Заказ снова станет активным и займёт бокс, если он назначен."} confirmLabel="Вернуть" />
        </div>
      )}
      {o.status !== "cancelled" && (
        <ol className="mb-5 flex items-center gap-2 text-sm" aria-label="Этапы заказа">
          {[["Принят", true], ["В работе", o.status === "in_progress" || o.status === "done"], ["Готово", o.status === "done"]].map(([label, reached], i) => (
            <li key={String(label)} className="flex items-center gap-2" aria-current={(i === 0 && o.status === "waiting") || (i === 1 && o.status === "in_progress") || (i === 2 && o.status === "done") ? "step" : undefined}>
              {i > 0 && <span className={`h-px w-6 sm:w-10 ${reached ? "bg-accent" : "bg-line2"}`} aria-hidden />}
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${reached ? "bg-accent-soft text-accent font-medium" : "text-muted border border-line"}`}>
                <span className={`size-1.5 rounded-full ${reached ? "bg-accent" : "bg-line2"}`} aria-hidden />{String(label)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {sp.startError && <div className="mb-4"><Notice tone="warn">Заказ принят, но работу начать не удалось: {sp.startError}</Notice></div>}
      {sp.photoError && <div className="mb-4"><Notice tone="warn">Заказ создан, но фото не загружены: {sp.photoError}</Notice></div>}

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader title="Услуги" />
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Услуга</th><th className="text-right">Норматив</th><th className="text-right">Цена</th>{active && <th className="w-12"><span className="sr-only">Действия</span></th>}</tr></thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}{i.qty > 1 ? ` × ${i.qty}` : ""}</td>
                      <td className="text-right text-muted num">{i.norm_minutes} мин</td>
                      <td className="text-right num">{rub(i.price_kop * i.qty)}</td>
                      {active && (
                        <td className="text-right">
                          {items.length > 1 && (
                            <ConfirmAction action={removeItemAction} hidden={{ orderId: o.id, itemId: i.id }} trigger={<Trash2 className="size-4" aria-label={`Удалить: ${i.name}`} />}
                              triggerVariant="ghost" title="Удалить услугу?" text={`«${i.name}» будет убрана из заказа, сумма пересчитается.`} confirmLabel="Удалить" />
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={2} className="px-[14px] py-3 font-medium">Итого</td><td className="text-right px-[14px] py-3 text-base font-semibold num">{rub(o.total_kop)}</td>{active && <td />}</tr></tfoot>
              </table>
            </div>
            {active && services.length > 0 && (
              <ActionForm action={addItemAction} resetOnSuccess className="flex gap-2 p-4 border-t border-line">
                <input type="hidden" name="orderId" value={o.id} />
                <Select name="serviceId" required defaultValue="" aria-label="Добавить услугу">
                  <option value="" disabled>Добавить услугу…</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.name} — {rub(s.price_kop)}</option>)}
                </Select>
                <SubmitButton variant="secondary">Добавить</SubmitButton>
              </ActionForm>
            )}
          </Card>

          <Card>
            <CardHeader title="Фотографии" hint="Доступны только сотрудникам с доступом к заказу" />
            <div className="px-4 pb-4 space-y-5">
              {(["intake", "after", "extra"] as PhotoCategory[]).map((cat) => {
                const list = photos.filter((p) => p.category === cat);
                if (list.length === 0) return null;
                return (
                  <div key={cat}>
                    <h3 className="text-xs font-medium text-muted mb-2">{PHOTO_CATEGORY_LABEL[cat]} · {list.length}</h3>
                    <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {list.map((p) => (
                        <li key={p.id} className="relative aspect-[4/3] rounded-[8px] overflow-hidden border border-line bg-surface2 row-enter group">
                          <a href={`/api/photos/${p.id}`} target="_blank" rel="noreferrer" aria-label={`Открыть фото ${p.original_name ?? p.id}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/photos/${p.id}`} alt={`${PHOTO_CATEGORY_LABEL[cat]}: ${o.plate}`} loading="lazy" className="size-full object-cover" />
                          </a>
                          <div className="absolute top-1 right-1">
                            <ConfirmAction action={deletePhotoAction} hidden={{ photoId: p.id }} trigger={<Trash2 className="size-4" aria-label="Удалить фото" />}
                              triggerVariant="secondary" title="Удалить фото?" text="Файл будет удалён с сервера без возможности восстановления." confirmLabel="Удалить" />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              {photos.length === 0 && <p className="text-sm text-muted">Фотографий пока нет.</p>}

              <ActionForm action={uploadPhotosAction} resetOnSuccess className="pt-4 border-t border-line space-y-3">
                <input type="hidden" name="orderId" value={o.id} />
                <Field label="Категория" className="max-w-56">
                  <Select name="category" defaultValue={o.status === "done" ? "after" : "intake"}>
                    {(Object.keys(PHOTO_CATEGORY_LABEL) as PhotoCategory[]).map((c) => <option key={c} value={c}>{PHOTO_CATEGORY_LABEL[c]}</option>)}
                  </Select>
                </Field>
                <PhotoPicker />
                <SubmitButton variant="secondary">Загрузить</SubmitButton>
              </ActionForm>
            </div>
          </Card>

          <Card>
            <CardHeader title="История заказа" />
            <ol className="px-4 pb-4 space-y-3">
              {events.map((ev) => (
                <li key={ev.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-2 rounded-full bg-bright shrink-0" aria-hidden />
                  <div>
                    <div><span className="font-medium">{EVENT_LABEL[ev.kind] ?? ev.kind}</span> <span className="text-muted">· {formatDateTime(ev.created_at, tz)}{ev.who ? ` · ${ev.who}` : ""}</span></div>
                    {ev.detail && <div className="text-muted">{ev.detail}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <dl className="space-y-3 text-sm">
              <Row label="Клиент" value={customer ? <>{customer.name}{customer.phone && <div className="text-muted num">{customer.phone}</div>}</> : "—"} />
              <Row label="Бокс" value={bay?.name ?? "Не назначен"} />
              <Row label="Ответственный" value={emp?.full_name ?? "Не назначен"} />
              <Row label="Принят" value={formatDateTime(o.received_at, tz)} />
              <Row label="Начат" value={formatDateTime(o.started_at, tz)} />
              <Row label={o.status === "cancelled" ? "Отменён" : "Завершён"} value={formatDateTime(o.finished_at, tz)} />
              <Row label="Длительность" value={
                spent !== null ? <>{formatDuration(spent)} <Badge tone={spent <= norm ? "ok" : "warn"}>{spent <= norm ? "в пределах норматива" : "дольше норматива"}</Badge></>
                  : o.status === "in_progress" && o.started_at ? <><Elapsed since={o.started_at} /> <span className="text-muted">из {formatDuration(norm)}</span></> : `Норматив ${formatDuration(norm)}`
              } />
              {o.comment && <Row label="Комментарий" value={o.comment} />}
            </dl>
          </Card>

          {(canManage || (user.role === "worker" && active)) && (
            <Card>
              <details>
                <summary className="px-4 py-3.5 cursor-pointer list-none flex items-center justify-between text-[15px] font-semibold">Исправить данные<span className="text-xs font-normal text-muted">номер, марка, клиент</span></summary>
                <ActionForm action={updateOrderInfoAction} className="px-4 pb-4 space-y-3 border-t border-line pt-3">
                  <input type="hidden" name="orderId" value={o.id} />
                  <Field label="Госномер" required><Input name="plate" defaultValue={o.plate} required autoCapitalize="characters" className="uppercase font-medium" /></Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Марка" required><Input name="brand" defaultValue={o.brand} required /></Field>
                    <Field label="Модель" required><Input name="model" defaultValue={o.model} required /></Field>
                  </div>
                  <Field label="Цвет"><Input name="color" defaultValue={o.color ?? ""} /></Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Клиент"><Input name="customerName" defaultValue={customer?.name ?? ""} /></Field>
                    <Field label="Телефон"><Input name="phone" type="tel" defaultValue={customer?.phone ?? ""} /></Field>
                  </div>
                  <Field label="Комментарий"><Input name="comment" defaultValue={o.comment ?? ""} maxLength={1000} /></Field>
                  <SubmitButton variant="secondary">Сохранить</SubmitButton>
                </ActionForm>
              </details>
            </Card>
          )}

          {canManage && active && (
            <Card>
              <CardHeader title="Назначение" />
              <ActionForm action={reassignAction} className="px-4 pb-4 space-y-3">
                <input type="hidden" name="orderId" value={o.id} />
                <Field label="Бокс">
                  <Select name="bayId" defaultValue={o.bay_id ?? ""}>
                    <option value="">Не назначен</option>
                    {freeBays.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                </Field>
                <Field label="Ответственный">
                  <Select name="employeeId" defaultValue={o.employee_id ?? ""}>
                    <option value="">Не назначен</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                  </Select>
                </Field>
                <SubmitButton variant="secondary">Сохранить</SubmitButton>
              </ActionForm>
            </Card>
          )}

          {o.status === "done" && (
            <Card>
              <CardHeader title="Начисления по заказу" hint="Зафиксированы на момент завершения" />
              {accrual.length === 0 ? <Empty title="Начислений нет" hint="У исполнителя не задан процент от услуг." /> : (
                <ul className="px-4 pb-4 space-y-3 text-sm">
                  {accrual.map((a, i) => (
                    <li key={i}><div className="flex justify-between font-medium"><span>{a.full_name}</span><span className="num">{rub(a.amount_kop)}</span></div><div className="text-xs text-muted mt-0.5">{a.basis}</div></li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted shrink-0">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
