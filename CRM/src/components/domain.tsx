import Link from "next/link";
import { Wrench } from "lucide-react";
import { Badge, ORDER_TONE, cx } from "./ui";
import { Elapsed } from "./client-bits";
import { Plate } from "./plate";
import { ORDER_STATUS_LABEL, formatTime } from "@/lib/format";
import { bayState, type BayRow } from "@/lib/queries";

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={ORDER_TONE[status]}>{ORDER_STATUS_LABEL[status as keyof typeof ORDER_STATUS_LABEL]}</Badge>;
}

export function BayCard({ bay, tz, compact }: { bay: BayRow; tz: string; compact?: boolean }) {
  const state = bayState(bay);
  const tone = state === "free" ? "ok" : state === "busy" ? "busy" : "warn";
  const label = state === "free" ? "Свободен" : state === "busy" ? (bay.status === "waiting" ? "Занят · ожидает" : "Занят") : "Обслуживание";
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-[15px]">{bay.name}</h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      {state === "busy" && (
        <div className="mt-3 space-y-1">
          <div className="flex items-center gap-2 flex-wrap"><Plate value={bay.plate ?? ""} size="md" /><span className="text-sm text-muted">{bay.brand} {bay.model}</span></div>
          {!compact && <div className="text-sm text-muted truncate">{bay.services}</div>}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
            {bay.employee_name && <span>{bay.employee_name}</span>}
            {bay.status === "in_progress" && bay.started_at ? (
              <span>с {formatTime(bay.started_at, tz)} · <Elapsed since={bay.started_at} /></span>
            ) : (
              <span>принят в {formatTime(bay.received_at, tz)}</span>
            )}
          </div>
        </div>
      )}
      {state === "free" && <p className="mt-3 text-sm text-muted">Готов принять машину</p>}
      {state === "maintenance" && (
        <p className="mt-3 text-sm text-muted flex items-center gap-1.5"><Wrench className="size-4" aria-hidden />Недоступен для заказов</p>
      )}
    </>
  );
  const cls = cx("block rounded-[10px] border p-4 border-l-4 transition-[border-color,transform] duration-150",
    state === "busy" ? "border-accent bg-accent-soft hover:-translate-y-px" : state === "free" ? "border-line border-l-ok bg-surface" : "border-line border-l-warn bg-surface");
  return bay.order_id ? <Link href={`/orders/${bay.order_id}`} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
