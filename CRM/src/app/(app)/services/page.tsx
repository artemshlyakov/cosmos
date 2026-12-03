import { requireUser } from "@/lib/auth";
import { listServices } from "@/lib/queries";
import { kopToInput, rub } from "@/lib/format";
import { saveServiceAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, Empty, Field, Input, PageHeader, Textarea } from "@/components/ui";

export const metadata = { title: "Услуги и цены" };

export default async function ServicesPage() {
  const user = await requireUser(["owner", "admin"]);
  const services = listServices(user.orgId, false);
  return (
    <>
      <PageHeader title="Услуги и цены" subtitle="Изменение цены не затрагивает уже оформленные заказы" />
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-3">
          {services.length === 0 && <Card><Empty title="Каталог пуст" hint="Добавьте первую услугу справа." /></Card>}
          {services.map((s) => (
            <Card key={s.id}>
              <details className="group">
                <summary className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer list-none">
                  <div>
                    <div className="font-medium">{s.name} {!s.active && <Badge>Отключена</Badge>}</div>
                    <div className="text-xs text-muted">{s.category} · {s.norm_minutes} мин</div>
                  </div>
                  <div className="num font-semibold">{rub(s.price_kop)}</div>
                </summary>
                <ServiceForm s={s} />
              </details>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader title="Новая услуга" />
          <ServiceForm />
        </Card>
      </div>
      <p className="text-xs text-muted mt-4">Особые проценты сотруднику за конкретную услугу задаются на карточке сотрудника (доступно владельцу).</p>
    </>
  );
}

function ServiceForm({ s }: { s?: { id: number; name: string; category: string; description: string | null; price_kop: number; norm_minutes: number; active: number } }) {
  return (
    <ActionForm action={saveServiceAction} resetOnSuccess={!s} className="px-4 pb-4 space-y-3 border-t border-line pt-4 first:border-0">
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Название" required><Input name="name" defaultValue={s?.name} required maxLength={80} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Категория" required><Input name="category" defaultValue={s?.category ?? "Мойка"} required list="svc-cats" /></Field>
        <Field label="Цена, ₽" required><Input name="price" inputMode="decimal" defaultValue={s ? kopToInput(s.price_kop) : ""} required /></Field>
        <Field label="Норматив, мин" required><Input name="norm" type="number" min={1} max={1440} defaultValue={s?.norm_minutes ?? 30} required /></Field>
      </div>
      <Field label="Описание"><Textarea name="description" rows={2} maxLength={300} defaultValue={s?.description ?? ""} /></Field>
      {s && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={!!s.active} className="size-4 accent-[var(--accent)]" />Доступна для выбора в заказах</label>}
      <SubmitButton variant={s ? "secondary" : "primary"}>{s ? "Сохранить" : "Добавить услугу"}</SubmitButton>
    </ActionForm>
  );
}
