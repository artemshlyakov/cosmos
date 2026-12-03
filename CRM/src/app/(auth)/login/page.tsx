import { redirect } from "next/navigation";
import { getUser, hasAnyProfile } from "@/lib/auth";
import { loginAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { Logo } from "@/components/brand";

export const metadata = { title: "Вход" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!hasAnyProfile()) redirect("/setup");
  if (await getUser()) redirect("/");
  return (
    <main className="min-h-dvh grid place-items-center px-4">
      <div className="w-full max-w-sm page-enter">
        <div className="mb-6 flex justify-center"><Logo className="text-lg" /></div>
        <div className="rounded-[12px] border border-line bg-surface p-5">
          <h1 className="text-lg font-semibold">Вход в систему</h1>
          <p className="text-sm text-muted mt-1 mb-4">Внутренняя система автомойки. Используйте логин, выданный владельцем.</p>
          <ActionForm action={loginAction} className="space-y-3">
            <Field label="Логин"><Input name="login" autoComplete="username" autoCapitalize="none" required autoFocus /></Field>
            <Field label="Пароль"><Input name="password" type="password" autoComplete="current-password" required /></Field>
            <SubmitButton size="lg" className="w-full">Войти</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </main>
  );
}
