"use client";

import { Children, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import clsx from "clsx";

type Opt = { value: string; label: string; disabled: boolean };

function flatten(children: ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>;
    if (el.type === "option") {
      const label = Children.toArray(el.props.children).join("");
      out.push({ value: el.props.value !== undefined ? String(el.props.value) : label, label, disabled: !!el.props.disabled });
    } else if (el.props.children) flatten(el.props.children, out);
  });
  return out;
}

type Props = {
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
};

/**
 * Замена нативного <select>: тот же API (name, value/defaultValue, onChange, required, <option>),
 * но с аккуратным списком; на телефоне открывается нижней шторкой с крупными пунктами.
 */
export function Select({ name, value, defaultValue, onChange, required, disabled, className, children, ...rest }: Props) {
  const options = flatten(children);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(String(defaultValue ?? options.find((o) => !o.disabled)?.value ?? ""));
  const current = controlled ? String(value) : inner;
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function openList() {
    if (disabled) return;
    const i = options.findIndex((o) => o.value === current);
    setActive(i >= 0 ? i : Math.max(0, options.findIndex((o) => !o.disabled)));
    setOpen(true);
  }

  function pick(o: Opt) {
    if (o.disabled) return;
    if (!controlled) setInner(o.value);
    onChange?.({ target: { value: o.value } });
    setOpen(false);
  }

  function step(dir: 1 | -1) {
    let i = active;
    for (let n = 0; n < options.length; n++) {
      i = (i + dir + options.length) % options.length;
      if (!options[i].disabled) { setActive(i); return; }
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openList(); }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Home") { e.preventDefault(); setActive(Math.max(0, options.findIndex((o) => !o.disabled))); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const o = options[active]; if (o) pick(o); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const i = options.findIndex((o, idx) => idx > active && !o.disabled && o.label.toLowerCase().startsWith(k));
      const j = i >= 0 ? i : options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(k));
      if (j >= 0) setActive(j);
    }
  }

  const placeholder = !selected || selected.disabled || selected.value === "";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={rest["aria-label"]}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={clsx(
          "w-full h-10 flex items-center justify-between gap-2 rounded-[8px] border border-line2 bg-surface pl-3 pr-2.5 text-left text-[15px] sm:text-sm",
          "transition-[border-color,box-shadow] duration-150 hover:border-muted/60 focus:border-bright focus:outline-none focus:ring-2 focus:ring-bright/25",
          "disabled:bg-surface2 disabled:text-muted disabled:pointer-events-none",
          open && "border-bright ring-2 ring-bright/25",
          className,
        )}
      >
        <span className={clsx("truncate", placeholder && "text-muted")}>{selected?.label || "Выберите"}</span>
        <ChevronDown className={clsx("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} aria-hidden />
      </button>

      {/* скрытое поле: отправляет значение с формой и даёт нативную проверку required */}
      <input
        tabIndex={-1}
        aria-hidden
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        onChange={() => {}}
        className="absolute left-0 bottom-0 w-full h-px opacity-0 pointer-events-none"
      />

      {open && (
        <>
          <div className="sm:hidden fixed inset-0 z-[60] bg-ink/35 [animation:fade-in_150ms_ease]" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); setOpen(false); }} aria-hidden />
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            onClick={(e) => e.preventDefault()}
            className={clsx(
              "z-[70] overflow-y-auto bg-surface border border-line2 py-1 pop-enter",
              "fixed inset-x-0 bottom-0 max-h-[65vh] rounded-t-[14px] pb-[max(0.5rem,env(safe-area-inset-bottom))]",
              "sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:right-0 sm:top-full sm:mt-1 sm:max-h-64 sm:rounded-[8px] sm:pb-1 sm:shadow-[0_6px_20px_rgba(32,36,43,0.12)]",
            )}
          >
            {options.map((o, i) => {
              if (o.disabled && o.value === "") return null; // пункт-заглушка не показываем в списке
              const isSel = o.value === current;
              return (
                <li
                  key={o.value + i}
                  data-i={i}
                  role="option"
                  aria-selected={isSel}
                  aria-disabled={o.disabled || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => !o.disabled && setActive(i)}
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); pick(o); }}
                  className={clsx(
                    "flex items-center justify-between gap-2 px-3 min-h-12 sm:min-h-9 text-[15px] sm:text-sm cursor-pointer select-none",
                    o.disabled ? "text-muted/60 cursor-not-allowed" : i === active ? "bg-surface2" : "",
                    isSel && !o.disabled && "text-accent font-medium",
                  )}
                >
                  <span className="truncate">{o.label}</span>
                  {isSel && <Check className="size-4 shrink-0" aria-hidden />}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
