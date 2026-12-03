"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { get, run, tx } from "@/lib/db";
import {
  audit, clearLoginFailures, createSession, destroySession, hasAnyProfile, hashPassword,
  loginLocked, registerLoginFailure, setSetting, verifyPassword,
} from "@/lib/auth";
import type { ActionState } from "@/components/action-form";
import { isValidTimezone } from "@/lib/format";

const loginSchema = z.object({ login: z.string().trim().min(1, "Введите логин"), password: z.string().min(1, "Введите пароль") });

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = loginSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const login = p.data.login.toLowerCase();
  if (loginLocked(login)) return { error: "Слишком много неудачных попыток. Повторите через 5 минут." };
  const row = get<{ id: number; password_hash: string; active: number; org_id: number }>(
    "SELECT id, password_hash, active, org_id FROM profiles WHERE login = ?", login,
  );
  // verifyPassword выполняем и для несуществующего логина, чтобы не раскрывать его наличие по времени ответа
  const ok = verifyPassword(p.data.password, row?.password_hash ?? "scrypt$00$00");
  if (!row || !row.active || !ok) {
    registerLoginFailure(login);
    return { error: "Неверный логин или пароль." };
  }
  clearLoginFailures(login);
  await createSession(row.id);
  audit({ id: row.id, orgId: row.org_id }, "auth.login");
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

const setupSchema = z.object({
  orgName: z.string().trim().min(2, "Укажите название организации").max(80),
  departmentName: z.string().trim().min(1, "Укажите название подразделения").max(80),
  fullName: z.string().trim().min(2, "Укажите имя владельца").max(80),
  login: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/, "Логин: 3–32 символа, латиница, цифры, . _ -"),
  password: z.string().min(10, "Пароль — не короче 10 символов").max(128),
  password2: z.string(),
  timezone: z.string().refine(isValidTimezone, "Неизвестный часовой пояс"),
}).refine((d) => d.password === d.password2, { message: "Пароли не совпадают", path: ["password2"] });

/** Первичная настройка: создаёт организацию, подразделение и владельца. Работает только пока нет ни одного пользователя. */
export async function setupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  if (hasAnyProfile()) return { error: "Система уже настроена." };
  const p = setupSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const profileId = tx(() => {
    const org = run("INSERT INTO organizations (name) VALUES (?)", d.orgName).id;
    run("INSERT INTO departments (org_id, name) VALUES (?, ?)", org, d.departmentName);
    setSetting(org, "timezone", d.timezone);
    const id = run(
      "INSERT INTO profiles (org_id, login, password_hash, full_name, role) VALUES (?, ?, ?, ?, 'owner')",
      org, d.login, hashPassword(d.password), d.fullName,
    ).id;
    audit({ id, orgId: org }, "system.setup", "organization", org, d.orgName);
    return id;
  });
  await createSession(profileId);
  redirect("/");
}
