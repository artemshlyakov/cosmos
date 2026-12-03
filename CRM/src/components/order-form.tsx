"use client";

import { useMemo, useState } from "react";
import { DatePicker } from "./date-picker";
import { Plate } from "./plate";
import { ActionForm, SubmitButton } from "./action-form";
import { PhotoPicker } from "./client-bits";
import { Card, CardHeader, Field, Input, Select, Textarea, LinkButton } from "./ui";
import { normalizePlate, rub } from "@/lib/format";
import type { KnownVehicle } from "@/lib/queries";
import { createOrderAction } from "@/app/actions/orders";

type Svc = { id: number; name: string; category: string; price_kop: number; norm_minutes: number };
type Bay = { id: number; name: string; department_id: number; busy: boolean; maintenance: boolean };
type Emp = { id: number; full_name: string; department_id: number; onShift: boolean; bayId: number | null };
type Dept = { id: number; name: string };

export function OrderForm({ vehicles, services, bays, employees, departments, lockedEmployeeId }: {
  vehicles: KnownVehicle[]; services: Svc[]; bays: Bay[]; employees: Emp[]; departments: Dept[]; lockedEmployeeId: number | null;
}) {
  const [dept, setDept] = useState(departments[0]?.id ?? 0);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [recv, setRecv] = useState("");
  const [f, setF] = useState({ plate: "", brand: "", model: "", color: "", customerName: "", phone: "" });
  const [known, setKnown] = useState<KnownVehicle | null>(null);

  // бокс, закреплённый за сотрудником на смене, подставляется сам (если свободен)
  const freeBayOf = (empId: string, deptId: number) => {
    const b = employees.find((e) => String(e.id) === empId)?.bayId;
    return b && bays.some((x) => x.id === b && x.department_id === deptId && !x.busy && !x.maintenance) ? String(b) : "";
  };
  const [emp, setEmp] = useState(lockedEmployeeId ? String(lockedEmployeeId) : "");
  const [bay, setBay] = useState(() => (lockedEmployeeId ? freeBayOf(String(lockedEmployeeId), departments[0]?.id ?? 0) : ""));
  function pickEmp(v: string) {
    setEmp(v);
    const b = freeBayOf(v, dept);
    if (b) setBay(b);
  }
  function pickDept(id: number) {
    setDept(id); setEmp(""); setBay("");
  }

  // подсказки прошлых клиентов: появляются под любым из полей машины/клиента и сужаются по всему, что уже введено
  const SUGGEST_FIELDS = ["plate", "brand", "model", "customerName", "phone"] as const;
  type SField = (typeof SUGGEST_FIELDS)[number];
  const [focus, setFocus] = useState<SField | null>(null);
  const digitsOf = (s: string) => s.replace(/\D/g, "");
  const suggestions = useMemo(() => {
    const checks: ((v: KnownVehicle) => boolean)[] = [];
    if (f.plate.trim()) { const q = normalizePlate(f.plate); checks.push((v) => v.plate.includes(q)); }
    if (f.brand.trim()) { const q = f.brand.trim().toLowerCase(); checks.push((v) => v.brand.toLowerCase().includes(q)); }
    if (f.model.trim()) { const q = f.model.trim().toLowerCase(); checks.push((v) => v.model.toLowerCase().includes(q)); }
    if (f.customerName.trim()) { const q = f.customerName.trim().toLowerCase(); checks.push((v) => (v.customer ?? "").toLowerCase().includes(q)); }
    if (digitsOf(f.phone).length >= 2) { const q = digitsOf(f.phone); checks.push((v) => digitsOf(v.phone ?? "").includes(q)); }
    const exact = normalizePlate(f.plate);
    return vehicles.filter((v) => checks.every((c) => c(v)) && v.plate !== exact).slice(0, 6);
  }, [f, vehicles]);

  function pickVehicle(v: KnownVehicle) {
    setKnown(v);
    setF({ plate: v.plate, brand: v.brand, model: v.model, color: v.color ?? "", customerName: v.customer ?? "", phone: v.phone ?? "" });
    setFocus(null);
  }

  /** Поле ввода с выпадающим списком подходящих клиентов */
  const suggestInput = (field: SField, input: React.ReactNode) => (
    <div className="relative">
      {input}
      {focus === field && suggestions.length > 0 && (
        <ul role="listbox" aria-label="Клиенты и машины, которые уже были" onClick={(e) => e.preventDefault()}
          className="absolute left-0 top-full mt-1 z-40 w-[min(360px,86vw)] rounded-[10px] border border-line2 bg-surface py-1 shadow-[0_6px_20px_rgba(32,36,43,0.12)] pop-enter">
          <li className="px-3 py-1 text-[11px] uppercase tracking-wide text-muted">{checksActive ? "Подходят из прошлых заездов — нажмите, чтобы подставить" : "Недавние автомобили"}</li>
          {suggestions.map((v) => (
            <li key={v.plate} role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pickVehicle(v)}
              className="px-3 py-2 cursor-pointer hover:bg-surface2 min-h-12 flex flex-col justify-center gap-0.5">
              <span className="flex items-center gap-2.5 normal-case tracking-normal"><Plate value={v.plate} size="sm" /><span className="text-sm">{v.brand} {v.model}</span></span>
              {(v.customer || v.phone) && <span className="text-xs text-muted">{[v.customer, v.phone].filter(Boolean).join(" · ")}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  const checksActive = SUGGEST_FIELDS.some((k) => f[k].trim() !== "");
  const sugProps = (field: SField) => ({ onFocus: () => setFocus(field), onBlur: () => setFocus((cur) => (cur === field ? null : cur)) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  // автозаполнение по номеру: подставляем данные прошлого заказа в пустые поля
  function onPlate(e: React.ChangeEvent<HTMLInputElement>) {
    const plate = e.target.value;
    const hit = vehicles.find((v) => v.plate === normalizePlate(plate)) ?? null;
    setKnown(hit);
    setF((p) => hit
      ? { plate, brand: p.brand || hit.brand, model: p.model || hit.model, color: p.color || (hit.color ?? ""),
          customerName: p.customerName || (hit.customer ?? ""), phone: p.phone || (hit.phone ?? "") }
      : { ...p, plate });
  }

  const total = useMemo(() => services.filter((s) => picked.has(s.id)).reduce((a, s) => a + s.price_kop, 0), [services, picked]);
  const minutes = useMemo(() => services.filter((s) => picked.has(s.id)).reduce((a, s) => a + s.norm_minutes, 0), [services, picked]);
  const categories = useMemo(() => [...new Set(services.map((s) => s.category))], [services]);
  const canStart = picked.size > 0 && !!bay && !!emp;
  const dBays = bays.filter((b) => b.department_id === dept);
  const dEmps = employees.filter((e) => e.department_id === dept);

  function toggle(id: number) {
    setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }

  return (
    <ActionForm action={createOrderAction} className="grid lg:grid-cols-3 gap-4 items-start">
      <div className="lg:col-span-2 space-y-4">
        <Card>
          <CardHeader title="Автомобиль и клиент" action={<Plate value={normalizePlate(f.plate) || "А000АА00"} size="md" className={f.plate ? "" : "opacity-40"} />} />
          <div className="px-4 pb-4 grid sm:grid-cols-6 gap-3">
            <Field label="Госномер" required className="sm:col-span-2">
              {suggestInput("plate", <Input name="plate" value={f.plate} onChange={onPlate} {...sugProps("plate")} required autoCapitalize="characters" autoComplete="off" placeholder="А123ВС77" className="uppercase tracking-wide font-medium" />)}
            </Field>
            <Field label="Марка" required className="sm:col-span-2">{suggestInput("brand", <Input name="brand" value={f.brand} onChange={set("brand")} {...sugProps("brand")} required autoComplete="off" placeholder="Toyota" />)}</Field>
            <Field label="Модель" required className="sm:col-span-2">{suggestInput("model", <Input name="model" value={f.model} onChange={set("model")} {...sugProps("model")} required autoComplete="off" placeholder="Camry" />)}</Field>
            <Field label="Цвет" className="sm:col-span-2"><Input name="color" value={f.color} onChange={set("color")} placeholder="Необязательно" /></Field>
            <Field label="Клиент" className="sm:col-span-2">{suggestInput("customerName", <Input name="customerName" value={f.customerName} onChange={set("customerName")} {...sugProps("customerName")} autoComplete="off" placeholder="Имя" />)}</Field>
            <Field label="Телефон" className="sm:col-span-2">{suggestInput("phone", <Input name="phone" value={f.phone} onChange={set("phone")} {...sugProps("phone")} type="tel" inputMode="tel" autoComplete="off" placeholder="+7 900 000-00-00" />)}</Field>
          </div>
          {known && <p className="px-4 pb-4 -mt-1 text-xs text-ok">Этот автомобиль уже был у нас: данные подставлены из прошлого заказа.</p>}
        </Card>

        <Card>
          <CardHeader title="Услуги" hint="Цена фиксируется в заказе на момент приёма" />
          <div className="px-4 pb-4 space-y-4">
            {services.length === 0 && <p className="text-sm text-muted">В каталоге нет активных услуг. Добавьте их в разделе «Услуги и цены».</p>}
            {categories.map((cat) => (
              <fieldset key={cat}>
                <legend className="text-xs font-medium text-muted mb-1.5">{cat}</legend>
                <div className="grid sm:grid-cols-2 gap-2">
                  {services.filter((s) => s.category === cat).map((s) => (
                    <label key={s.id}
                      className={`flex items-center gap-3 rounded-[8px] border px-3 min-h-12 cursor-pointer transition-colors duration-150 ${picked.has(s.id) ? "border-accent bg-accent-soft" : "border-line hover:border-line2"}`}>
                      <input type="checkbox" name="serviceIds" value={s.id} checked={picked.has(s.id)} onChange={() => toggle(s.id)} className="size-4 accent-[var(--accent)]" />
                      <span className="flex-1 text-sm">{s.name}</span>
                      <span className="text-sm font-medium num">{rub(s.price_kop)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Фотографии при приёме" hint="Снимите состояние кузова: на телефоне откроется камера" />
          <div className="px-4 pb-4"><PhotoPicker label="Снять или выбрать фото" /></div>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-20">
        <Card>
          <CardHeader title="Назначение" />
          <div className="px-4 pb-4 space-y-3">
            {departments.length > 1 ? (
              <Field label="Подразделение">
                <Select name="departmentId" value={dept} onChange={(e) => pickDept(Number(e.target.value))}>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </Field>
            ) : <input type="hidden" name="departmentId" value={dept} />}
            <Field label="Бокс" hint={bay && emp && freeBayOf(emp, dept) === bay ? "Подставлен бокс сотрудника на смене" : "Занятые боксы недоступны"}>
              <Select name="bayId" value={bay} onChange={(e) => setBay(e.target.value)}>
                <option value="">Назначить позже</option>
                {dBays.map((b) => (
                  <option key={b.id} value={b.id} disabled={b.busy || b.maintenance}>
                    {b.name}{b.maintenance ? " — обслуживание" : b.busy ? " — занят" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            {lockedEmployeeId ? (
              <>
                <input type="hidden" name="employeeId" value={lockedEmployeeId} />
                <p className="text-sm text-muted">Ответственный: вы</p>
              </>
            ) : (
              <Field label="Ответственный">
                <Select name="employeeId" value={emp} onChange={(e) => pickEmp(e.target.value)}>
                  <option value="">Назначить позже</option>
                  {dEmps.map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.onShift ? "" : " (не на смене)"}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Время приёма" hint="Если не указано — текущее время">
              <DatePicker withTime value={recv} onChange={setRecv} placeholder="Сейчас" aria-label="Время приёма" />
            </Field>
            <input type="hidden" name="receivedAt" value={recv ? new Date(recv).toISOString() : ""} />
            <Field label="Комментарий"><Textarea name="comment" rows={3} maxLength={1000} placeholder="Особенности, пожелания клиента" /></Field>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">Итого</span>
            <span className="text-2xl font-semibold num">{rub(total)}</span>
          </div>
          <p className="text-xs text-muted mt-0.5">Услуг: {picked.size}{minutes ? ` · по нормативу ${minutes} мин` : ""}</p>
          <div className="mt-4 hidden lg:flex flex-col gap-2">
            <SubmitButton size="lg" name="startNow" value="1" disabled={!canStart} className="w-full">Принять и начать мойку</SubmitButton>
            <SubmitButton size="lg" variant="secondary" disabled={picked.size === 0} className="w-full">Только принять</SubmitButton>
            {!canStart && <p className="text-xs text-muted">Чтобы начать сразу, выберите услугу, бокс и ответственного.</p>}
            <LinkButton href="/orders" variant="ghost">Отмена</LinkButton>
          </div>
        </Card>
      </div>
      <div className="lg:hidden fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom)+1px)] z-30 border-t border-line bg-surface px-4 py-2.5 flex items-center gap-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
        <div className="leading-tight">
          <div className="text-xs text-muted">Итого · услуг: {picked.size}</div>
          <div className="text-lg font-semibold num">{rub(total)}</div>
        </div>
        <SubmitButton variant="secondary" size="lg" disabled={picked.size === 0}>Принять</SubmitButton>
        <SubmitButton size="lg" name="startNow" value="1" disabled={!canStart} className="flex-1">Принять и начать</SubmitButton>
      </div>
    </ActionForm>
  );
}
