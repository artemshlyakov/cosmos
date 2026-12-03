import Link from "next/link";
import {
  Loader2, CarFront, Contact, CalendarClock, Receipt, Wallet, Warehouse, Tags, Users, ClipboardList, Inbox, Camera, History, UserCog, ListChecks,
  BarChart3, CalendarDays, Settings, Sparkles, type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import { createElement, type ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes } from "react";

export const cx = clsx;

// ---------- кнопки ----------
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-[8px] font-medium whitespace-nowrap select-none " +
  "transition-[background-color,border-color,transform,box-shadow] duration-150 active:scale-[0.98] " +
  "disabled:opacity-50 disabled:pointer-events-none";
const btnVariant = {
  primary: "bg-accent text-onaccent hover:bg-accent-hover",
  secondary: "bg-surface text-ink border border-line2 hover:bg-surface2",
  danger: "bg-surface text-bad border border-line2 hover:bg-bad-soft hover:border-bad/40",
  ghost: "text-muted hover:bg-surface2 hover:text-ink",
} as const;
const btnSize = { md: "h-10 px-4 text-sm", sm: "h-8 px-3 text-[13px]", lg: "h-12 px-5 text-base" } as const;

export function btnClass(variant: keyof typeof btnVariant = "secondary", size: keyof typeof btnSize = "md", extra?: string) {
  return clsx(btnBase, btnVariant[variant], btnSize[size], extra);
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof btnVariant; size?: keyof typeof btnSize; loading?: boolean;
};
export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button className={btnClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <Loader2 className="spinner size-4" aria-hidden />}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "secondary", size = "md", className, children }: {
  href: string; variant?: keyof typeof btnVariant; size?: keyof typeof btnSize; className?: string; children: ReactNode;
}) {
  return <Link href={href} className={btnClass(variant, size, className)}>{children}</Link>;
}

// ---------- карточки ----------
export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={clsx("rounded-[12px] border border-line bg-surface shadow-[var(--shadow)]", className)}>{children}</section>;
}

// Иконка по смыслу заголовка: одинаково оформляет карточки и пустые состояния во всём приложении
const ICON_RULES: [RegExp, LucideIcon][] = [
  [/фото/i, Camera], [/истори|журнал/i, History], [/назначен|ответствен/i, UserCog], [/услуг|категори|популярн/i, Tags],
  [/автомобил|заказ|машин/i, CarFront], [/клиент/i, Contact], [/смен/i, CalendarClock], [/расход/i, Receipt],
  [/выплат|начисл|зарплат|корректир/i, Wallet], [/бокс/i, Warehouse], [/сотрудник|команд/i, Users],
  [/выруч|динамик|статист|результат|недел|час|сравнен/i, BarChart3], [/календар|день/i, CalendarDays], [/настро|организ/i, Settings],
  [/запис|операц|список|подразделен/i, ClipboardList], [/исправ/i, ListChecks],
];
function iconFor(text: string): LucideIcon {
  return ICON_RULES.find(([re]) => re.test(text))?.[1] ?? Sparkles;
}

export function CardHeader({ title, action, hint, icon }: { title: string; action?: ReactNode; hint?: string; icon?: LucideIcon }) {
  const iconEl = createElement(icon ?? iconFor(title), { className: "size-[18px]" });
  return (
    <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="size-8 shrink-0 grid place-items-center rounded-[8px] bg-accent-soft text-accent" aria-hidden>{iconEl}</span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-tight">{title}</h2>
          {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap max-sm:[&>:first-child]:col-span-2 max-sm:[&>:last-child:nth-child(even)]:col-span-2">{actions}</div>}
    </div>
  );
}

// ---------- бейджи статусов (цвет + текст, всегда с подписью) ----------
const tones = {
  ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad",
  info: "bg-accent-soft text-accent", neutral: "bg-surface2 text-muted", busy: "bg-accent text-onaccent",
} as const;
const dots = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", info: "bg-accent", neutral: "bg-muted", busy: "bg-onaccent" } as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone])}>
      <span className={clsx("size-1.5 rounded-full", dots[tone])} aria-hidden />
      {children}
    </span>
  );
}

export const ORDER_TONE: Record<string, Tone> = { waiting: "warn", in_progress: "info", done: "ok", cancelled: "bad" };

// ---------- формы ----------
const control =
  "w-full rounded-[8px] border border-line2 bg-surface px-3 text-[15px] sm:text-sm text-ink placeholder:text-muted/70 " +
  "transition-[border-color,box-shadow] duration-150 hover:border-muted/60 focus:border-bright focus:outline-none focus:ring-2 focus:ring-bright/25 " +
  "disabled:bg-surface2 disabled:text-muted";

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={clsx(control, "h-10", className)} {...p} />;
}
export { Select } from "./select";
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={clsx(control, "py-2 min-h-20", className)} {...p} />;
}

export function Field({ label, hint, children, className, required }: {
  label: string; hint?: string; children: ReactNode; className?: string; required?: boolean;
}) {
  return (
    <label className={clsx("block", className)}>
      <span className="block text-[13px] font-medium mb-1">
        {label}{required && <span className="text-bad" aria-hidden> *</span>}
      </span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}

export function Empty({ title, hint, action, icon }: { title: string; hint?: string; action?: ReactNode; icon?: LucideIcon }) {
  const iconEl = createElement(icon ?? (ICON_RULES.find(([re]) => re.test(title))?.[1] ?? Inbox), { className: "size-6", strokeWidth: 1.75 });
  return (
    <div className="px-4 py-10 text-center">
      <span className="mx-auto mb-3 size-12 grid place-items-center rounded-full bg-surface2 text-muted" aria-hidden>{iconEl}</span>
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm text-muted mt-1 max-w-sm mx-auto">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad" | "ok"; children: ReactNode }) {
  const m = { info: "bg-accent-soft text-accent border-accent/20", warn: "bg-warn-soft text-warn border-warn/20", bad: "bg-bad-soft text-bad border-bad/20", ok: "bg-ok-soft text-ok border-ok/20" };
  return <div role={tone === "bad" ? "alert" : "status"} className={clsx("rounded-[8px] border px-3 py-2 text-sm", m[tone])}>{children}</div>;
}

export function Stat({ label, value, hint, icon, tone = "info" }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "info" | "ok" | "warn" }) {
  const chip = { info: "bg-accent-soft text-accent", ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn" }[tone];
  return (
    <div className="rounded-[12px] border border-line bg-surface p-4 shadow-[var(--shadow)]">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-medium text-muted">{label}</div>
        {icon && <span className={clsx("size-8 grid place-items-center rounded-[8px] [&>svg]:size-[18px]", chip)} aria-hidden>{icon}</span>}
      </div>
      <div className="mt-2 text-2xl sm:text-[28px] leading-8 font-semibold tracking-tight num whitespace-nowrap">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}
