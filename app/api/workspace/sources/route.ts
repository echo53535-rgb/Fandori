import {
  sessionStore,
  assertOrigin,
  boundedBody,
} from "@/lib/server/product-session";
import { uploadSource } from "@/lib/server/product-service";
import { requireProject } from "@/lib/data/product-repository";
import { createProductRepository } from "@/lib/data/product-repository";
function privateJson(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "private, no-store");
  return Response.json(data, { ...init, headers });
}
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    assertOrigin(request);
    const bytes = await boundedBody(request, 6 * 1024 * 1024);
    const copy = new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
      body: bytes,
    });
    const form = await copy.formData();
    if (form.get("rights") !== "yes")
      throw new Error("请确认你有权使用上传资料。");
    const projectId = String(form.get("projectId") ?? "");
    const meta = {
      title: String(form.get("title") ?? ""),
      author: String(form.get("author") ?? ""),
      sourceType: String(form.get("sourceType") ?? ""),
      language: String(form.get("language") ?? ""),
      description: String(form.get("description") ?? ""),
    };
    const file = form.get("file");
    let content: Uint8Array, name: string, format: string;
    if (file instanceof File) {
      name = file.name;
      format = name.split(".").pop()?.toLowerCase() ?? "";
      if (format === "markdown") format = "md";
      if (!["txt", "md", "docx", "pdf", "epub"].includes(format))
        throw new Error("仅接受 TXT、Markdown、DOCX、PDF 或 EPUB。");
      const allowed = [
        "",
        "application/octet-stream",
        "text/plain",
        "text/markdown",
        "application/pdf",
        "application/epub+zip",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ];
      if (!allowed.includes(file.type))
        throw new Error("文件 MIME 类型不受支持。");
      content = new Uint8Array(await file.arrayBuffer());
    } else {
      name = "粘贴文本.txt";
      format = "paste";
      content = new TextEncoder().encode(String(form.get("text") ?? ""));
    }
    return privateJson(
      await uploadSource(
        await sessionStore(),
        projectId,
        meta,
        content,
        name,
        format,
      ),
    );
  } catch (error) {
    return privateJson(
      { error: error instanceof Error ? error.message : "上传失败。" },
      { status: 400 },
    );
  }
}
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    const projectId = q.get("project") ?? "",
      sourceId = q.get("source") ?? "";
    const store = await sessionStore();
    const s = await store.read();
    requireProject(s, projectId);
    const repo = createProductRepository(store);
    const source = await repo.getSourceMetadata({ projectId }, sourceId);
    if (!source) return privateJson({ error: "资料不存在。" }, { status: 404 });
    if (q.has("query"))
      return privateJson({
        results: await repo.searchSource(
          { projectId },
          sourceId,
          q.get("query") ?? "",
        ),
      });
    if (q.has("reference")) {
      const ref = await repo.getSourceReference(
        { projectId },
        sourceId,
        q.get("reference")!,
      );
      return ref
        ? privateJson(ref)
        : privateJson({ error: "引用不存在。" }, { status: 404 });
    }
    if (q.has("section")) {
      const section = await repo.getSourceSection(
        { projectId },
        sourceId,
        q.get("section")!,
      );
      return section
        ? privateJson(section)
        : privateJson({ error: "章节不存在。" }, { status: 404 });
    }
    return privateJson(
      {
        source,
        sections: s.sections.filter(
          (x) => x.projectId === projectId && x.sourceId === sourceId,
        ),
        document: s.documents
          .filter((x) => x.projectId === projectId && x.sourceId === sourceId)
          .map(({ fileName, format, byteSize }) => ({
            fileName,
            format,
            byteSize,
          })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return privateJson({ error: "资料不存在或无访问权限。" }, { status: 404 });
  }
}
