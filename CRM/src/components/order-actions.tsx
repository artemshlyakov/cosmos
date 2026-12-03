import Link from "next/link";
import { CheckCircle2, Play } from "lucide-react";
import { ConfirmAction, QuickAction } from "./action-form";
import { completeOrderAction, startOrderAction } from "@/app/actions/orders";
import { rub } from "@/lib/format";
import type { OrderListRow } from "@/lib/queries";

/** Главная кнопка строки: «Начать» для ожидающих, «Готово» для тех, что в работе — без захода в заказ */
export function RowAction({ o }: { o: OrderListRow }) {
  if (o.status === "waiting") {
    return o.bay_id && o.employee_id
      ? <QuickAction action={startOrderAction} hidden={{ orderId: o.id }} size="sm"><Play className="size-3.5" aria-hidden />Начать</QuickAction>
      : <Link href={`/orders/${o.id}`} className="text-xs text-warn font-medium hover:underline">Назначьте бокс и сотрудника</Link>;
  }
  if (o.status === "in_progress") {
    return (
      <ConfirmAction action={completeOrderAction} hidden={{ orderId: o.id }} trigger={<><CheckCircle2 className="size-3.5" aria-hidden />Готово</>}
        triggerVariant="primary" variant="primary" title="Завершить заказ?" text={`${o.plate}: итог ${rub(o.total_kop)} будет зафиксирован, исполнителю рассчитаются начисления.`} confirmLabel="Завершить" />
    );
  }
  return null;
}

