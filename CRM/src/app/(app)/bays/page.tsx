import { requireUser, getTimezone } from "@/lib/auth";
import { listBays, bayState } from "@/lib/queries";
import { all } from "@/lib/db";
import { PageHeader, Empty, Card, LinkButton, Badge } from "@/components/ui";
import { BayCard } from "@/components/domain";
import { AutoRefresh } from "@/components/client-bits";

export const metadata = { title: "Боксы" };

export default async function BaysPage() {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const bays = listBays(user);
  const depts = new Map(all<{ id: number; name: string }>("SELECT id, name FROM departments WHERE org_id = ?", user.orgId).map((d) => [d.id, d.name]));
  const groups = new Map<number, typeof bays>();
  for (const b of bays) groups.set(b.department_id, [...(groups.get(b.department_id) ?? []), b]);
  const free = bays.filter((b) => bayState(b) === "free").length;

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Боксы" subtitle={`Свободно ${free} из ${bays.length}`}
        actions={user.role !== "worker" ? <LinkButton href="/settings#bays">Настроить боксы</LinkButton> : undefined} />
      {bays.length === 0 ? (
        <Card><Empty title="Боксы не настроены" hint="Добавьте боксы в настройках — их количество не ограничено." /></Card>
      ) : (
        [...groups].map(([deptId, list]) => (
          <section key={deptId} className="mb-6">
            {(user.role === "owner" && groups.size > 1) && <h2 className="text-sm font-medium text-muted mb-2">{depts.get(deptId)} <Badge>{list.length}</Badge></h2>}
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {list.map((b) => <BayCard key={b.id} bay={b} tz={tz} />)}
            </div>
          </section>
        ))
      )}
    </>
  );
}
