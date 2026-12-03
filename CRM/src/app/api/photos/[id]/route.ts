import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { get, DATA_DIR } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { loadOrderFor } from "@/lib/orders";

// Фото не лежат в public: отдаются только вошедшему пользователю, имеющему доступ к заказу.
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const photo = get<{ order_id: number; file_name: string; mime: string }>(
    "SELECT order_id, file_name, mime FROM order_photos WHERE id = ?", Number(id),
  );
  if (!photo) return new NextResponse("Not found", { status: 404 });
  try {
    loadOrderFor(user, photo.order_id);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
  const file = path.join(DATA_DIR, "uploads", path.basename(photo.file_name));
  if (!fs.existsSync(file)) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(fs.readFileSync(file), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
