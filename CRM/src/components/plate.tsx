import clsx from "clsx";

const SIZES = {
  sm: { box: "h-6 text-[13px] rounded-[4px] border", main: "px-1.5", region: "px-1 min-w-7", rus: "text-[6px]" },
  md: { box: "h-8 text-[17px] rounded-[5px] border-2", main: "px-2", region: "px-1.5 min-w-9", rus: "text-[7px]" },
  lg: { box: "h-11 text-[26px] rounded-[7px] border-2", main: "px-3", region: "px-2 min-w-12", rus: "text-[9px]" },
} as const;

/**
 * Номерной знак РФ: «А123ВС77» рисуется как настоящая табличка с регионом и флагом.
 * Номера нестандартного вида (транзит, прицепы и т.п.) показываются как есть в такой же рамке.
 */
export function Plate({ value, size = "md", className }: { value: string; size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  const m = value.match(/^([A-ZА-Я])(\d{3})([A-ZА-Я]{2})(\d{2,3})$/);
  return (
    <span
      role="img"
      aria-label={`Номер ${value}`}
      className={clsx("inline-flex items-stretch overflow-hidden border-[#1b1f24] bg-white text-[#1b1f24] font-bold leading-none tabular-nums align-middle select-text", s.box, className)}
    >
      <span className={clsx("flex items-center tracking-[0.06em] whitespace-nowrap", s.main)} style={{ fontFamily: "Arial, 'Segoe UI', sans-serif" }}>
        {m ? `${m[1]}${m[2]}${m[3]}` : value || "—"}
      </span>
      {m && (
        <span className={clsx("flex flex-col items-center justify-center gap-px border-l-[inherit] border-[#1b1f24]", s.region)} style={{ borderLeftWidth: size === "sm" ? 1 : 2 }}>
          <span className="tracking-wide" style={{ fontSize: "0.82em" }}>{m[4]}</span>
          <span className="flex items-center gap-0.5">
            <span className={clsx("font-bold", s.rus)}>RUS</span>
            <span className="flex flex-col overflow-hidden rounded-[1px]" aria-hidden>
              <span className="block h-[1.5px] w-2 bg-white outline outline-[0.5px] outline-[#1b1f24]/30" />
              <span className="block h-[1.5px] w-2 bg-[#1c57a5]" />
              <span className="block h-[1.5px] w-2 bg-[#d52b1e]" />
            </span>
          </span>
        </span>
      )}
    </span>
  );
}
