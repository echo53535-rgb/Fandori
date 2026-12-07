import type { readProductWorkspace } from "../../lib/server/product-service";
export type ProductSnapshot = Awaited<ReturnType<typeof readProductWorkspace>>;
export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "请求失败，请重试。");
  return data as T;
}
export function action<T = unknown>(op: string, data: unknown) {
  return api<T>("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, data }),
  });
}
