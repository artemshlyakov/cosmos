"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import clsx from "clsx";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const p2 = (n: number) => String(n).padStart(2, "0");

type Parts = { y: number; m: number; d: number; h: number; min: number };

function parse(v: string | undefined): Parts | null {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3], h: +(m[4] ?? 0), min: +(m[5] ?? 0) } : null;
}
const fmt = (p: Parts, withTime: boolean) =>
  `${p.y}-${p2(p.m + 1)}-${p2(p.d)}${withTime ? `T${p2(p.h)}:${p2(p.min)}` : ""}`;
const nowParts = (): Parts => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate(), h: n.getHours(), min: n.getMinutes() }; };

type Props = {
  name?: string;
  /** "YYYY-MM-DD" или "YYYY-MM-DDTHH:mm" (локальное время браузера) */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  withTime?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
};

/** Календарь вместо нативного date/datetime-local: понедельник первым, русские названия, выбор времени, «Сегодня» и «Очистить» */
export function DatePicker({ name, value, defaultValue, onChange, withTime = false, placeholder, className, ...rest }: Props) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue ?? "");
  const cur = controlled ? value : inner;
  const sel = parse(cur);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ right: false, up: false });
  const [view, setView] = useState<{ y: number; m: number }>(() => { const b = sel ?? nowParts(); return { y: b.y, m: b.m }; });
  const root = useRef<HTMLDivElement>(null);
  const hoursRef = useRef<HTMLDivElement>(null);
  const minsRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  // если календарь не помещается на экране — прокручиваем страницу к нему
  useEffect(() => {
    if (open) popRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  useEffect(() => {
    if (!open || !withTime) return;
    for (const r of [hoursRef, minsRef]) r.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
  }, [open, withTime]);

  function commit(p: Parts) {
    const v = fmt(p, withTime);
    if (!controlled) setInner(v);
    onChange?.(v);
  }
  function openIt() {
    const b = sel ?? nowParts();
    setView({ y: b.y, m: b.m });
    // не даём календарю уехать за край экрана
    const r = root.current?.getBoundingClientRect();
    if (r) setPlace({ right: r.left + 296 > window.innerWidth - 8, up: window.innerHeight - r.bottom < (withTime ? 470 : 380) && r.top - 64 >= (withTime ? 470 : 380) });
    setOpen(true);
  }
  function shift(delta: number) {
    setView((v) => { const d = new Date(v.y, v.m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  }

  // сетка: 6 недель, первая колонка — понедельник
  const first = new Date(view.y, view.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => new Date(view.y, view.m, 1 - offset + i));
  const today = nowParts();
  const base = sel ?? { ...today, h: today.h, min: Math.floor(today.min / 5) * 5 };

  const label = sel ? `${p2(sel.d)}.${p2(sel.m + 1)}.${sel.y}${withTime ? `, ${p2(sel.h)}:${p2(sel.min)}` : ""}` : "";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-pop`}
        aria-label={rest["aria-label"]}
        onClick={() => (open ? setOpen(false) : openIt())}
        className={clsx(
          "w-full h-10 flex items-center justify-between gap-2 rounded-[8px] border border-line2 bg-surface pl-3 pr-2.5 text-left text-[15px] sm:text-sm",
          "transition-[border-color,box-shadow] duration-150 hover:border-muted/60 focus:border-bright focus:outline-none focus:ring-2 focus:ring-bright/25",
          open && "border-bright ring-2 ring-bright/25", className,
        )}
      >
        <span className={clsx("truncate num", !label && "text-muted")}>{label || placeholder || (withTime ? "Сейчас" : "Выберите дату")}</span>
        <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {name && <input type="hidden" name={name} value={cur} />}

      {open && (
        <>
          <div className="sm:hidden fixed inset-0 z-[60] bg-ink/35 [animation:fade-in_150ms_ease]" onClick={() => setOpen(false)} aria-hidden />
          <div
            ref={popRef}
            id={`${id}-pop`}
            role="dialog"
            aria-label="Выбор даты"
            onClick={(e) => e.preventDefault()}
            className={clsx(
              "z-[70] bg-surface border border-line2 p-3 pop-enter",
              "fixed inset-x-0 bottom-0 rounded-t-[14px] pb-[max(0.75rem,env(safe-area-inset-bottom))]",
              "sm:absolute sm:inset-x-auto sm:w-[296px]",
              place.right ? "sm:right-0" : "sm:left-0",
              place.up ? "sm:bottom-full sm:mb-1" : "sm:bottom-auto sm:top-full sm:mt-1",
              "sm:rounded-[10px] sm:shadow-[0_8px_24px_rgba(32,36,43,0.14)]",
            )}
          >
            <div className="flex items-center justify-between mb-2">
              <button type="button" onClick={() => shift(-1)} aria-label="Предыдущий месяц" className="size-9 grid place-items-center rounded-[8px] text-muted hover:bg-surface2 hover:text-ink transition-colors"><ChevronLeft className="size-5" aria-hidden /></button>
              <div className="font-semibold text-sm" aria-live="polite">{MONTHS[view.m]} {view.y}</div>
              <button type="button" onClick={() => shift(1)} aria-label="Следующий месяц" className="size-9 grid place-items-center rounded-[8px] text-muted hover:bg-surface2 hover:text-ink transition-colors"><ChevronRight className="size-5" aria-hidden /></button>
            </div>

            <div className="grid grid-cols-7 text-center text-xs text-muted mb-1">
              {WEEKDAYS.map((w, i) => <div key={w} className={clsx("py-1", i > 4 && "text-bad/70")}>{w}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {cells.map((c) => {
                const inMonth = c.getMonth() === view.m;
                const isSel = !!sel && sel.y === c.getFullYear() && sel.m === c.getMonth() && sel.d === c.getDate();
                const isToday = today.y === c.getFullYear() && today.m === c.getMonth() && today.d === c.getDate();
                return (
                  <button
                    key={c.getTime()}
                    type="button"
                    aria-pressed={isSel}
                    aria-label={c.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}
                    onClick={() => {
                      commit({ y: c.getFullYear(), m: c.getMonth(), d: c.getDate(), h: base.h, min: base.min });
                      if (!withTime) setOpen(false); else if (!inMonth) setView({ y: c.getFullYear(), m: c.getMonth() });
                    }}
                    className={clsx(
                      "h-10 sm:h-9 rounded-[8px] text-sm num transition-colors duration-100",
                      isSel ? "bg-accent text-onaccent font-semibold" : "hover:bg-surface2",
                      !isSel && !inMonth && "text-muted/50",
                      !isSel && isToday && "ring-1 ring-inset ring-bright font-semibold text-accent",
                    )}
                  >{c.getDate()}</button>
                );
              })}
            </div>

            {withTime && (
              <div className="mt-3 pt-3 border-t border-line flex items-center gap-3">
                <span className="text-xs text-muted w-12">Время</span>
                <Column refEl={hoursRef} label="Часы" count={24} step={1} active={sel ? sel.h : -1} onPick={(h) => commit({ ...base, h })} />
                <span className="text-muted">:</span>
                <Column refEl={minsRef} label="Минуты" count={60} step={1} active={sel ? sel.min : -1} onPick={(min) => commit({ ...base, min })} />
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-line flex items-center justify-between">
              <button type="button" onClick={() => { const n = nowParts(); commit(n); setView({ y: n.y, m: n.m }); if (!withTime) setOpen(false); }}
                className="h-9 px-2 rounded-[8px] text-sm text-accent hover:bg-accent-soft transition-colors">{withTime ? "Сейчас" : "Сегодня"}</button>
              <div className="flex gap-1">
                <button type="button" onClick={() => { if (!controlled) setInner(""); onChange?.(""); setOpen(false); }}
                  className="h-9 px-2 rounded-[8px] text-sm text-muted hover:bg-surface2 inline-flex items-center gap-1"><X className="size-3.5" aria-hidden />Очистить</button>
                {withTime && <button type="button" onClick={() => setOpen(false)} className="h-9 px-3 rounded-[8px] text-sm font-medium bg-accent text-onaccent hover:bg-accent-hover transition-colors">Готово</button>}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Column({ refEl, label, count, step, active, onPick }: {
  refEl: React.RefObject<HTMLDivElement | null>; label: string; count: number; step: number; active: number; onPick: (n: number) => void;
}) {
  const items = Array.from({ length: Math.ceil(count / step) }, (_, i) => i * step);
  return (
    <div ref={refEl} role="listbox" aria-label={label} className="h-28 flex-1 overflow-y-auto rounded-[8px] border border-line py-1">
      {items.map((n) => (
        <button key={n} type="button" role="option" aria-selected={n === active} onClick={() => onPick(n)}
          className={clsx("w-full h-8 text-sm num transition-colors", n === active ? "bg-accent text-onaccent font-semibold" : "hover:bg-surface2")}>{p2(n)}</button>
      ))}
    </div>
  );
}
