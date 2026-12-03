import { requireUser, visibleDepartments } from "@/lib/auth";
import { createEmployeeAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardHeader, Field, Input, LinkButton, PageHeader, Select, Notice } from "@/components/ui";

export const metadata = { title: "Новый сотрудник" };

export default async function NewEmployeePage() {
  const user = await requireUser(["owner", "admin"]);
  const depts = visibleDepartments(user);
  return (
    <>
      <PageHeader title="Новый сотрудник" />
      <Card className="max-w-2xl">
        <CardHeader title="Данные сотрудника" />
        <ActionForm action={createEmployeeAction} className="px-4 pb-4 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Имя и фамилия" required><Input name="fullName" required autoComplete="off" /></Field>
            <Field label="Телефон"><Input name="phone" type="tel" inputMode="tel" autoComplete="off" /></Field>
            {depts.length > 1 ? (
              <Field label="Подразделение" required>
                <Select name="departmentId" required defaultValue="">{<option value="" disabled>Выберите</option>}{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
              </Field>
            ) : <input type="hidden" name="departmentId" value={depts[0]?.id} />}
            {user.role === "owner" && (
              <Field label="Роль в системе">
                <Select name="role" defaultValue="worker"><option value="worker">Сотрудник / мойщик</option><option value="admin">Администратор</option></Select>
              </Field>
            )}
          </div>
          <fieldset className="border-t border-line pt-4">
            <legend className="text-sm font-medium">Доступ в систему <span className="text-muted font-normal">(необязательно)</span></legend>
            <p className="text-xs text-muted mb-3">Если оставить пустым, сотрудник появится в списках, но войти в CRM не сможет.</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Логин"><Input name="login" autoCapitalize="none" autoComplete="off" /></Field>
              <Field label="Пароль" hint="Не короче 10 символов"><Input name="password" type="password" autoComplete="new-password" /></Field>
            </div>
          </fieldset>
          <Notice>Схему оплаты задаёт владелец на карточке сотрудника.</Notice>
          <div className="flex gap-2"><SubmitButton>Создать</SubmitButton><LinkButton href="/employees">Отмена</LinkButton></div>
        </ActionForm>
      </Card>
    </>
  );
}
