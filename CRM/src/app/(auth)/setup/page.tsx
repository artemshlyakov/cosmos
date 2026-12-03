import { redirect } from "next/navigation";
import { hasAnyProfile } from "@/lib/auth";
import { setupAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input, Notice } from "@/components/ui";
import { Logo } from "@/components/brand";
import { DEFAULT_TZ } from "@/lib/format";

export const metadata = { title: "Первая настройка" };
export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (hasAnyProfile()) redirect("/login");
  return (
    <main className="min-h-dvh grid place-items-center px-4 py-8">
      <div className="w-full max-w-md page-enter">
        <div className="mb-6 flex justify-center"><Logo className="text-lg" /></div>
        <div className="rounded-[12px] border border-line bg-surface p-5">
          <h1 className="text-lg font-semibold">Первая настройка</h1>
          <p className="text-sm text-muted mt-1 mb-4">Создайте организацию и учётную запись владельца. Данные хранятся в базе на этом сервере.</p>
          <ActionForm action={setupAction} className="space-y-3">
            <Field label="Название организации" required><Input name="orgName" defaultValue="COSMOS" required /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Первое подразделение" required><Input name="departmentName" defaultValue="Автомойка" required /></Field>
              <Field label="Часовой пояс" required><Input name="timezone" defaultValue={DEFAULT_TZ} required /></Field>
            </div>
            <Field label="Имя владельца" required><Input name="fullName" autoComplete="name" required /></Field>
            <Field label="Логин" hint="Латиница, цифры, . _ -" required><Input name="login" autoComplete="username" autoCapitalize="none" required /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Пароль" hint="Не короче 10 символов" required><Input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
              <Field label="Повторите пароль" required><Input name="password2" type="password" autoComplete="new-password" minLength={10} required /></Field>
            </div>
            <Notice>Эта страница доступна только пока в системе нет ни одного пользователя.</Notice>
            <SubmitButton size="lg" className="w-full">Создать и войти</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </main>
  );
}
