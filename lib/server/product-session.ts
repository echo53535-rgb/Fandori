import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { ProductStore } from "../data/product-store";
export async function sessionStore() {
  const jar = await cookies();
  let token = jar.get("fandori_product")?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    token = randomBytes(32).toString("hex");
    jar.set("fandori_product", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return new ProductStore(token);
}
export function assertOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  let same = false;
  try {
    same =
      !!origin &&
      new URL(origin).host === host &&
      ["http:", "https:"].includes(new URL(origin).protocol);
  } catch {}
  if (!same) throw new Error("请求来源不受支持。");
}
export async function boundedBody(request: Request, max: number) {
  const length = Number(request.headers.get("content-length"));
  if (length > max) throw new Error("请求超过大小限制。");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("请求内容为空。");
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new Error("请求超过大小限制。");
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}
