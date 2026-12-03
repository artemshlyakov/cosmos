import Link from "next/link";
import { UserPlus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listEmployees } from "@/lib/queries";
import { all } from "@/lib/db";
import { ROLE_LABEL, type Role } from "@/lib/format";
import { Badge, Card, Empty, LinkButton, Notice, PageHeader } from "@/components/ui";
import { ConfirmAction, QuickAction } from "@/components/action-form";
import { removeEmployeeAction, restoreEmployeeAction } from "@/app/actions/admin";
import { Trash2 } from "lucide-react";

export const metadata = { title: "Сотрудники" };

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser(["owner", "admin"]);
  const emps = listEmployees(user);
  const onShift = new Set(all<{ employee_id: number }>("SELECT employee_id FROM shifts WHERE ended_at IS NULL AND org_id = ?", user.orgId).map((s) => s.employee_id));
  return (
    <>
      <PageHeader title="Сотрудники" actions={<LinkButton href="/employees/new" variant="primary"><UserPlus className="size-4" aria-hidden />Добавить сотрудника</LinkButton>} />
      {sp.done && <div className="mb-4"><Notice tone="ok">{sp.done}</Notice></div>}
      <Card>
        {emps.length === 0 ? <Empty title="Сотрудников пока нет" hint="Добавьте первого сотрудника, чтобы открывать смены и назначать заказы." /> : (
          <ul className="divide-y divide-line">
            {emps.map((e) => (
              <li key={e.id} className="flex items-center gap-2 pr-3 hover:bg-surface2/60 transition-colors">
                <Link href={`/employees/${e.id}`} className="flex-1 min-w-0 flex items-center justify-between gap-3 pl-4 py-3">
                  <div>
                    <div className="font-medium">{e.full_name}</div>
                    <div className="text-xs text-muted">{e.role ? ROLE_LABEL[e.role as Role] : "Без доступа в систему"} · {e.department_name}{e.phone ? ` · ${e.phone}` : ""}</div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {onShift.has(e.id) && <Badge tone="ok">На смене</Badge>}
                    {!e.active && <Badge tone="neutral">Неактивен</Badge>}
                  </div>
                </Link>
                {e.active ? (
                  <ConfirmAction action={removeEmployeeAction} hidden={{ id: e.id }} trigger={<><Trash2 className="size-4" aria-hidden /><span className="max-sm:sr-only">Убрать</span></>} triggerVariant="ghost"
                    title={`Убрать сотрудника «${e.full_name}»?`}
                    text="Если у сотрудника есть заказы, смены или начисления, он будет скрыт из списков, а вся история сохранится. Если истории нет, карточка удалится совсем." confirmLabel="Убрать" />
                ) : (
                  <QuickAction action={restoreEmployeeAction} hidden={{ id: e.id }} variant="secondary" size="sm">Вернуть</QuickAction>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
