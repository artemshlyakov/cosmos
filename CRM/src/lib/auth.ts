import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { all, get, run } from "./db";
import { DEFAULT_TZ, type Role } from "./format";

const COOKIE = "cosmos_session";
const SESSION_DAYS = 14;

export type User = {
  id: number;
  orgId: number;
  departmentId: number | null;
  role: Role;
  fullName: string;
  login: string;
  employeeId: number | null;
};

// ---------- пароли (scrypt) ----------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

// ---------- защита от подбора пароля ----------
const attempts = new Map<string, { count: number; until: number }>();
export function loginLocked(login: string): boolean {
  const a = attempts.get(login);
  return !!a && a.until > Date.now() && a.count >= 5;
}
export function registerLoginFailure(login: string) {
  const a = attempts.get(login);
  const now = Date.now();
  if (!a || a.until < now) attempts.set(login, { count: 1, until: now + 5 * 60_000 });
  else a.count += 1;
}
export function clearLoginFailures(login: string) {
  attempts.delete(login);
}

// ---------- сессии ----------
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function createSession(profileId: number) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  run("DELETE FROM sessions WHERE expires_at < ?", new Date().toISOString());
  run("INSERT INTO sessions (token_hash, profile_id, expires_at) VALUES (?, ?, ?)", sha(token), profileId, expires.toISOString());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
  jar.delete(COOKIE);
}

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = get<{
    id: number; org_id: number; department_id: number | null; role: Role; full_name: string; login: string; employee_id: number | null;
  }>(
    `SELECT p.id, p.org_id, p.department_id, p.role, p.full_name, p.login, e.id AS employee_id
       FROM sessions s
       JOIN profiles p ON p.id = s.profile_id AND p.active = 1
       LEFT JOIN employees e ON e.profile_id = p.id
      WHERE s.token_hash = ? AND s.expires_at > ?`,
    sha(token), new Date().toISOString(),
  );
  if (!row) return null;
  return {
    id: row.id, orgId: row.org_id, departmentId: row.department_id, role: row.role,
    fullName: row.full_name, login: row.login, employeeId: row.employee_id,
  };
});

export function hasAnyProfile(): boolean {
  return !!get("SELECT 1 AS x FROM profiles LIMIT 1");
}

/** Для страниц и серверных действий: без входа — на /login, без нужной роли — ошибка доступа. */
export async function requireUser(roles?: Role[]): Promise<User> {
  const user = await getUser();
  if (!user) redirect(hasAnyProfile() ? "/login" : "/setup");
  if (roles && !roles.includes(user.role)) redirect("/?denied=1");
  return user;
}

export class ForbiddenError extends Error {}

/** Для серверных действий: возвращает пользователя или бросает ForbiddenError */
export async function actionUser(roles?: Role[]): Promise<User> {
  const user = await getUser();
  if (!user) throw new ForbiddenError("Сессия истекла. Войдите заново.");
  if (roles && !roles.includes(user.role)) throw new ForbiddenError("Недостаточно прав для этого действия.");
  return user;
}

// ---------- доступ к подразделениям ----------
export function canAccessDept(user: User, departmentId: number): boolean {
  return user.role === "owner" || user.departmentId === departmentId;
}

/** SQL-фильтр по подразделению: владелец видит всё, остальные — только своё */
export function deptWhere(user: User, column: string): { sql: string; params: number[] } {
  if (user.role === "owner") return { sql: "1=1", params: [] };
  return { sql: `${column} = ?`, params: [user.departmentId ?? -1] };
}

export function visibleDepartments(user: User): { id: number; name: string }[] {
  if (user.role === "owner") {
    return all("SELECT id, name FROM departments WHERE org_id = ? AND active = 1 ORDER BY name", user.orgId);
  }
  return all("SELECT id, name FROM departments WHERE id = ?", user.departmentId ?? -1);
}

// ---------- настройки ----------
export function getSetting(orgId: number, key: string, fallback = ""): string {
  return get<{ value: string }>("SELECT value FROM settings WHERE org_id = ? AND key = ?", orgId, key)?.value ?? fallback;
}

export function setSetting(orgId: number, key: string, value: string) {
  run(
    "INSERT INTO settings (org_id, key, value) VALUES (?, ?, ?) ON CONFLICT(org_id, key) DO UPDATE SET value = excluded.value",
    orgId, key, value,
  );
}

export function getTimezone(orgId: number): string {
  return getSetting(orgId, "timezone", DEFAULT_TZ);
}

// ---------- журнал действий ----------
export function audit(
  user: Pick<User, "id" | "orgId">,
  action: string,
  entity?: string,
  entityId?: number,
  detail?: string,
  departmentId?: number | null,
) {
  run(
    "INSERT INTO audit_logs (org_id, department_id, profile_id, action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    user.orgId, departmentId ?? null, user.id, action, entity ?? null, entityId ?? null, detail ?? null, new Date().toISOString(),
  );
}
