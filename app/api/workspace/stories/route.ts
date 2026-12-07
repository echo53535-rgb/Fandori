import { sessionStore } from "@/lib/server/product-session";
import { requireUniverse } from "@/lib/data/product-repository";
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    const projectId = q.get("project") ?? "",
      universeId = q.get("universe") ?? "";
    const s = await (await sessionStore()).read();
    requireUniverse(s, projectId, universeId);
    return Response.json(
      {
        stories: s.stories.filter(
          (x) => x.projectId === projectId && x.universeId === universeId,
        ),
        chapters: s.chapters
          .filter(
            (x) => x.projectId === projectId && x.universeId === universeId,
          )
          .sort((a, b) => a.order - b.order),
        plotPoints: s.plotPoints.filter(
          (x) => x.projectId === projectId && x.universeId === universeId,
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      { error: "Story 范围不存在或无权限。" },
      { status: 404 },
    );
  }
}
