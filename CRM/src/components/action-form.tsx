"use client";

import { createContext, useContext, useRef, useState, useTransition, type ReactNode, type FormEvent } from "react";
import { Button, Notice } from "./ui";

export type ActionState = { error?: string; ok?: string; duplicate?: boolean } | null;
export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

const PendingCtx = createContext(false);
const StateCtx = createContext<ActionState>(null);
export const useFormState2 = () => useContext(StateCtx);

/**
 * Форма с серверным действием. Не сбрасывает введённые поля при ошибке валидации
 * (в отличие от стандартного <form action>), показывает ошибку и состояние загрузки.
 */
export function ActionForm({
  action, children, className, resetOnSuccess, onDone,
}: {
  action: FormAction; children: ReactNode; className?: string; resetOnSuccess?: boolean; onDone?: () => void;
}) {
  const [state, setState] = useState<ActionState>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // submitter нужен, чтобы в данные попало имя/значение нажатой кнопки (например, «Принять и начать»)
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter as HTMLButtonElement | null);
    start(async () => {
      try {
        const res = await action(state, fd);
        setState(res);
        if (res?.ok) {
          if (resetOnSuccess) ref.current?.reset();
          onDone?.();
        }
      } catch (err) {
        // redirect() внутри действия обрабатывается Next.js; здесь — только неожиданные сбои сети/сервера
        if (err && typeof err === "object" && "digest" in err) throw err;
        setState({ error: "Не удалось выполнить действие. Проверьте соединение и повторите." });
      }
    });
  }

  return (
    <PendingCtx.Provider value={pending}>
      <StateCtx.Provider value={state}>
        <form ref={ref} onSubmit={onSubmit} className={className}>
          {state?.error && !state.duplicate && <div className="mb-3"><Notice tone="bad">{state.error}</Notice></div>}
          {state?.duplicate && (
            <div className="mb-3 space-y-2">
              <Notice tone="warn">{state.error}</Notice>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="allowDuplicate" value="1" className="size-4 accent-[var(--accent)]" required />
                Подтверждаю: это новый заказ для той же машины
              </label>
            </div>
          )}
          {state?.ok && <div className="mb-3"><Notice tone="ok">{state.ok}</Notice></div>}
          {children}
        </form>
      </StateCtx.Provider>
    </PendingCtx.Provider>
  );
}

export function SubmitButton({
  children, variant = "primary", size = "md", className, disabled, name, value,
}: {
  children: ReactNode; variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md" | "lg"; className?: string; disabled?: boolean; name?: string; value?: string;
}) {
  const pending = useContext(PendingCtx);
  return (
    <Button type="submit" name={name} value={value} variant={variant} size={size} loading={pending} disabled={disabled} className={className}>
      {children}
    </Button>
  );
}

/** Кнопка с подтверждением в модальном окне (<dialog>): удаление, отмена заказа, закрытие смены */
export function ConfirmAction({
  action, hidden, trigger, title, text, confirmLabel, variant = "danger", triggerVariant = "danger", triggerSize = "sm", children,
}: {
  action: FormAction; hidden: Record<string, string | number>; trigger: ReactNode; title: string; text: string; confirmLabel: string;
  variant?: "primary" | "danger"; triggerVariant?: "secondary" | "danger" | "ghost" | "primary"; triggerSize?: "sm" | "md"; children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button type="button" variant={triggerVariant} size={triggerSize} onClick={() => ref.current?.showModal()}>{trigger}</Button>
      <dialog ref={ref} className="modal" aria-labelledby="confirm-title" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <ActionForm action={action} onDone={() => ref.current?.close()} className="p-5">
          <h2 id="confirm-title" className="text-base font-semibold">{title}</h2>
          <p className="text-sm text-muted mt-1.5">{text}</p>
          {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={String(v)} />)}
          {children && <div className="mt-3">{children}</div>}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => ref.current?.close()}>Отмена</Button>
            <SubmitButton variant={variant}>{confirmLabel}</SubmitButton>
          </div>
        </ActionForm>
      </dialog>
    </>
  );
}

/** Простая кнопка-действие без подтверждения (один клик), например «Начать работу» */
export function QuickAction({
  action, hidden, children, variant = "primary", size = "md", className,
}: {
  action: FormAction; hidden: Record<string, string | number>; children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md" | "lg"; className?: string;
}) {
  return (
    <ActionForm action={action} className="inline-block">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={String(v)} />)}
      <SubmitButton variant={variant} size={size} className={className}>{children}</SubmitButton>
    </ActionForm>
  );
}
