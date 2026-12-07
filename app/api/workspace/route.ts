import {
  sessionStore,
  assertOrigin,
  boundedBody,
} from "@/lib/server/product-session";
import {
  readProductWorkspace,
  applyProductAction,
} from "@/lib/server/product-service";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    return Response.json(
      await readProductWorkspace(
        await sessionStore(),
        q.get("project") ?? undefined,
        q.get("universe") ?? undefined,
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      { error: "资料不存在或无访问权限。" },
      { status: 404 },
    );
  }
}
export async function POST(request: Request) {
  try {
    assertOrigin(request);
    const body = JSON.parse(
      (await boundedBody(request, 300000)).toString("utf8"),
    );
    return Response.json(await applyProductAction(await sessionStore(), body));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "操作失败。" },
      { status: 400 },
    );
  }
}
