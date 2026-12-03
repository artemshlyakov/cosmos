"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Camera, Moon, Sun, X } from "lucide-react";
import clsx from "clsx";
import { formatDuration, rub } from "@/lib/format";
import type { NavItem } from "./nav";
import { navIcons } from "./nav";

/** Плавное изменение числа (≈400 мс). При prefers-reduced-motion показывает значение сразу. */
export function AnimatedNumber({ value, kind = "int" }: { value: number; kind?: "int" | "money" }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || from.current === value) { from.current = value; setShown(value); return; }
    const start = performance.now(); const a = from.current; const dur = 400;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="num">{kind === "money" ? rub(shown) : String(shown)}</span>;
}

/** Сколько времени прошло с момента ISO-метки; обновляется раз в 30 секунд */
export function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return <span className="num" suppressHydrationWarning>{formatDuration((now - new Date(since).getTime()) / 60000)}</span>;
}

export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Основная навигация" className="flex flex-col gap-0.5 overflow-y-auto -mx-1 px-1">
      {items.map((it, idx) => {
        const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
        const Icon = navIcons[it.icon];
        const newGroup = idx === 0 || items[idx - 1].group !== it.group;
        return (
          <div key={it.href} className="contents">
            {newGroup && <div className={clsx("px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted", idx > 0 && "pt-4")}>{it.group}</div>}
            <Link href={it.href} aria-current={active ? "page" : undefined}
              className={clsx("relative flex items-center gap-3 rounded-[10px] px-3 h-10 text-[15px] transition-colors duration-150",
                active ? "bg-accent-soft text-accent font-semibold" : "text-ink font-medium hover:bg-surface2")}>
              {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent" aria-hidden />}
              <Icon className="size-5" strokeWidth={active ? 2.25 : 2} aria-hidden />{it.label}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}

/** Нижняя панель на телефоне: 4 главных раздела + «Ещё» */
export function BottomNav({ primary, more }: { primary: NavItem[]; more: NavItem[] }) {
  const path = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === path; // меню закрывается при переходе на другую страницу
  const setOpen = (v: boolean | ((x: boolean) => boolean)) => setOpenPath((cur) => ((typeof v === "function" ? v(cur === path) : v) ? path : null));
  const isActive = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const Icon = navIcons;
  return (
    <>
      {open && (
        <div className="lg:hidden fixed inset-0 z-30 bg-ink/30 [animation:fade-in_150ms_ease]" onClick={() => setOpen(false)} aria-hidden />
      )}
      {open && (
        <div className="lg:hidden fixed left-3 right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 rounded-[12px] border border-line bg-surface p-2 pop-enter">
          {more.map((it) => {
            const I = Icon[it.icon];
            return (
              <Link key={it.href} href={it.href} className={clsx("flex items-center gap-3 h-12 px-3 rounded-[8px] text-[15px] font-medium", isActive(it.href) ? "bg-accent-soft text-accent font-semibold" : "text-ink")}>
                <I className="size-5" aria-hidden />{it.label}
              </Link>
            );
          })}
        </div>
      )}
      <nav aria-label="Навигация" className="lg:hidden shrink-0 relative z-40 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${primary.length + (more.length ? 1 : 0)}, minmax(0,1fr))` }}>
          {primary.map((it) => {
            const I = Icon[it.icon];
            const a = isActive(it.href);
            return (
              <li key={it.href}>
                <Link href={it.href} aria-current={a ? "page" : undefined}
                  className={clsx("flex flex-col items-center justify-center gap-0.5 h-16 text-xs transition-colors", a ? "text-accent font-semibold" : "text-ink font-medium")}>
                  <I className="size-6" strokeWidth={a ? 2.25 : 2} aria-hidden />{it.short ?? it.label}
                </Link>
              </li>
            );
          })}
          {more.length > 0 && (
            <li>
              <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
                className={clsx("w-full flex flex-col items-center justify-center gap-0.5 h-16 text-xs", open ? "text-accent font-semibold" : "text-ink font-medium")}>
                {(() => { const I = Icon.more; return <I className="size-6" aria-hidden />; })()}Ещё
              </button>
            </li>
          )}
        </ul>
      </nav>
    </>
  );
}

/** Выбор фото с камеры телефона или из галереи, с превью и удалением до отправки */
export function PhotoPicker({ name = "photos", label = "Добавить фото" }: { name?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach(URL.revokeObjectURL), [urls]);

  function sync(next: File[]) {
    setFiles(next);
    const dt = new DataTransfer();
    next.forEach((f) => dt.items.add(f));
    if (input.current) input.current.files = dt.files;
  }

  return (
    <div>
      <input ref={input} id={`pp-${name}`} type="file" name={name} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple
        className="sr-only" onChange={(e) => sync([...files, ...Array.from(e.target.files ?? [])].slice(0, 12))} />
      <label htmlFor={`pp-${name}`}
        className="inline-flex items-center gap-2 h-10 px-4 rounded-[8px] border border-line2 bg-surface text-sm font-medium cursor-pointer hover:bg-surface2 transition-colors has-[:focus-visible]:outline">
        <Camera className="size-4" aria-hidden />{label}
      </label>
      {files.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2">
          {files.map((f, i) => (
            <li key={f.name + i} className="relative aspect-square rounded-[8px] overflow-hidden border border-line bg-surface2 row-enter">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {urls[i] && <img src={urls[i]} alt={`Предпросмотр: ${f.name}`} className="size-full object-cover" />}
              <button type="button" onClick={() => sync(files.filter((_, j) => j !== i))}
                className="absolute top-1 right-1 size-7 grid place-items-center rounded-full bg-surface/90 border border-line text-ink hover:bg-surface"
                aria-label={`Убрать ${f.name}`}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Периодически обновляет серверные данные страницы (не чаще раза в 30 с и только на видимой вкладке) */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

/** Переключатель светлой и тёмной темы; выбор хранится в браузере */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    // синхронизируем с тем, что выставил inline-скрипт до отрисовки
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("cosmos-theme", next ? "dark" : "light"); } catch { /* приватный режим */ }
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={dark} aria-label={dark ? "Включить светлую тему" : "Включить тёмную тему"}
      title={dark ? "Светлая тема" : "Тёмная тема"}
      className="size-10 grid place-items-center rounded-[8px] text-muted hover:bg-surface2 hover:text-ink transition-colors">
      {dark ? <Sun className="size-[18px]" aria-hidden /> : <Moon className="size-[18px]" aria-hidden />}
    </button>
  );
}

/** Время в работе против норматива: шкала заполняется, при превышении норматива становится оранжевой */
export function ProgressTimer({ since, normMinutes }: { since: string; normMinutes: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const spent = Math.max(0, (now - new Date(since).getTime()) / 60000);
  const pct = normMinutes > 0 ? Math.min(100, (spent / normMinutes) * 100) : 0;
  const over = normMinutes > 0 && spent > normMinutes;
  return (
    <div className="min-w-0" suppressHydrationWarning>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className={clsx("font-semibold num", over && "text-warn")}>{formatDuration(spent)}</span>
        <span className="text-xs text-muted num">норма {formatDuration(normMinutes)}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-surface2 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={normMinutes} aria-valuenow={Math.round(spent)} aria-label="Время работы относительно норматива">
        <div className={clsx("h-full rounded-full transition-[width] duration-500", over ? "bg-warn" : "bg-accent")} style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
    </div>
  );
}
