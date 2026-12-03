"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { get, run, DATA_DIR } from "@/lib/db";
import { actionUser, audit, ForbiddenError, type User } from "@/lib/auth";
import {
  UserError, addItem, cancelOrder, completeOrder, createOrder, event, loadOrderFor, reassign, removeItem, reopenOrder, startOrder, updateOrderInfo,
} from "@/lib/orders";
import type { ActionState } from "@/components/action-form";
import type { PhotoCategory } from "@/lib/format";

function fail(e: unknown): ActionState {
  if (e instanceof UserError) {
    if (e.message.startsWith("DUPLICATE:")) return { error: e.message.slice(10), duplicate: true };
    return { error: e.message };
  }
  if (e instanceof ForbiddenError) return { error: e.message };
  console.error(e);
  return { error: "Внутренняя ошибка. Подробности в журнале сервера." };
}

const opt = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const optId = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);

const newOrderSchema = z.object({
  plate: z.string().trim().min(3, "Укажите государственный номер").max(12),
  brand: z.string().trim().min(1, "Укажите марку").max(40),
  model: z.string().trim().min(1, "Укажите модель").max(40),
  customerName: z.string().trim().max(80),
  phone: z.string().trim().max(24).regex(/^[\d+()\-\s]*$/, "Телефон: только цифры, +, скобки и дефис"),
  comment: z.string().trim().max(1000),
});

// ---------- фотографии ----------
const MAX_PHOTO = 12 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };

function sniff(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(4, 8).toString() === "ftyp") return "image/heic";
  return null;
}

async function savePhotos(user: User, orderId: number, category: PhotoCategory, files: File[]) {
  const dir = path.join(DATA_DIR, "uploads");
  fs.mkdirSync(dir, { recursive: true });
  let saved = 0;
  for (const f of files) {
    if (!f || f.size === 0) continue;
    if (f.size > MAX_PHOTO) throw new UserError(`Файл «${f.name}» больше 12 МБ.`);
    const buf = Buffer.from(await f.arrayBuffer());
    const mime = sniff(buf); // тип определяем по содержимому, а не по заявленному браузером
    if (!mime) throw new UserError(`Файл «${f.name}» не является поддерживаемым изображением.`);
    const name = `${crypto.randomUUID()}.${EXT[mime]}`;
    fs.writeFileSync(path.join(dir, name), buf);
    run(
      "INSERT INTO order_photos (order_id, category, file_name, original_name, mime, size, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
      orderId, category, name, f.name.slice(0, 120), mime, buf.length, user.id,
    );
    saved++;
  }
  if (saved) event(orderId, user, "photos_added", `Фото: ${saved}`);
  return saved;
}

export async function createOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: number;
  try {
    const user = await actionUser();
    const p = newOrderSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const serviceIds = fd.getAll("serviceIds").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
    const departmentId = optId(fd.get("departmentId")) ?? user.departmentId;
    if (!departmentId) return { error: "Выберите подразделение." };
    const phone = opt(p.data.phone);
    if (p.data.customerName === "" && phone) return { error: "Укажите имя клиента или уберите телефон." };
    const receivedRaw = opt(fd.get("receivedAt"));
    const receivedAt = receivedRaw ? new Date(receivedRaw) : new Date();
    if (Number.isNaN(receivedAt.getTime())) return { error: "Некорректное время приёма." };
    id = createOrder(user, {
      departmentId, plate: p.data.plate, brand: p.data.brand, model: p.data.model, color: opt(fd.get("color")),
      customerName: p.data.customerName, phone, serviceIds, bayId: optId(fd.get("bayId")), employeeId: optId(fd.get("employeeId")),
      receivedAt: receivedAt.toISOString(), comment: opt(p.data.comment), allowDuplicate: fd.get("allowDuplicate") === "1",
    });
    const photos = fd.getAll("photos").filter((x): x is File => x instanceof File);
    try {
      await savePhotos(user, id, "intake", photos);
    } catch (e) {
      // заказ уже создан — не теряем его из-за проблемного фото
      revalidatePath("/", "layout");
      redirect(`/orders/${id}?photoError=${encodeURIComponent((e as Error).message)}`);
    }
    // «Принять и начать»: сразу переводим заказ в работу; если нельзя (нет смены и т.п.) — заказ остаётся в ожидании
    if (fd.get("startNow") === "1") {
      try {
        startOrder(user, id, null);
      } catch (e) {
        if (e instanceof UserError) {
          revalidatePath("/", "layout");
          redirect(`/orders/${id}?startError=${encodeURIComponent(e.message)}`);
        }
        throw e;
      }
    }
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return fail(e);
  }
  revalidatePath("/", "layout");
  redirect(`/orders/${id}`);
}

type Op = (user: User, fd: FormData) => void | Promise<void>;
function orderOp(op: Op, okText?: string) {
  return async (_: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      const user = await actionUser();
      await op(user, fd);
    } catch (e) {
      return fail(e);
    }
    revalidatePath("/", "layout");
    return okText ? { ok: okText } : { ok: "Готово" };
  };
}
const oid = (fd: FormData) => {
  const n = optId(fd.get("orderId"));
  if (!n) throw new UserError("Не указан заказ.");
  return n;
};

export const startOrderAction = orderOp((u, fd) => startOrder(u, oid(fd), optId(fd.get("bayId"))), "Работа начата");
export const completeOrderAction = orderOp((u, fd) => completeOrder(u, oid(fd)), "Заказ завершён, начисления рассчитаны");
export const cancelOrderAction = orderOp((u, fd) => cancelOrder(u, oid(fd), String(fd.get("reason") ?? "").trim().slice(0, 300)), "Заказ отменён");
export const addItemAction = orderOp((u, fd) => {
  const sid = optId(fd.get("serviceId"));
  if (!sid) throw new UserError("Выберите услугу.");
  addItem(u, oid(fd), sid);
}, "Услуга добавлена");
export const removeItemAction = orderOp((u, fd) => {
  const iid = optId(fd.get("itemId"));
  if (!iid) throw new UserError("Позиция не указана.");
  removeItem(u, oid(fd), iid);
}, "Услуга удалена");
export const reassignAction = orderOp((u, fd) => reassign(u, oid(fd), optId(fd.get("bayId")), optId(fd.get("employeeId"))), "Сохранено");

export async function uploadPhotosAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const order = loadOrderFor(user, oid(fd));
    const cat = String(fd.get("category"));
    if (!["intake", "after", "extra"].includes(cat)) throw new UserError("Выберите категорию фото.");
    const files = fd.getAll("photos").filter((x): x is File => x instanceof File && x.size > 0);
    if (files.length === 0) throw new UserError("Выберите хотя бы одну фотографию.");
    const n = await savePhotos(user, order.id, cat as PhotoCategory, files);
    audit(user, "order.photos", "order", order.id, `+${n}`, order.department_id);
    revalidatePath(`/orders/${order.id}`);
    return { ok: `Загружено фото: ${n}` };
  } catch (e) {
    return fail(e);
  }
}

export const deletePhotoAction = orderOp((user, fd) => {
  const pid = optId(fd.get("photoId"));
  const photo = pid ? get<{ id: number; order_id: number; file_name: string }>("SELECT id, order_id, file_name FROM order_photos WHERE id = ?", pid) : undefined;
  if (!photo) throw new UserError("Фото не найдено.");
  const order = loadOrderFor(user, photo.order_id);
  run("DELETE FROM order_photos WHERE id = ?", photo.id);
  try { fs.unlinkSync(path.join(DATA_DIR, "uploads", photo.file_name)); } catch { /* файл уже удалён */ }
  event(order.id, user, "photo_deleted", "Фото удалено");
  audit(user, "order.photo.delete", "order", order.id, undefined, order.department_id);
}, "Фото удалено");

export const reopenOrderAction = orderOp((u, fd) => reopenOrder(u, oid(fd)), "Заказ возвращён");

export const updateOrderInfoAction = orderOp((u, fd) => {
  const p = newOrderSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) throw new UserError(p.error.issues[0].message);
  const phone = opt(p.data.phone);
  if (p.data.customerName === "" && phone) throw new UserError("Укажите имя клиента или уберите телефон.");
  updateOrderInfo(u, oid(fd), {
    plate: p.data.plate, brand: p.data.brand, model: p.data.model, color: opt(fd.get("color")),
    customerName: p.data.customerName, phone, comment: opt(p.data.comment),
  });
}, "Данные сохранены");
