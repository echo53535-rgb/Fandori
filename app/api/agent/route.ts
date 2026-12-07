import { z } from "zod";
import {
  sessionStore,
  assertOrigin,
  boundedBody,
} from "@/lib/server/product-session";
import {
  createConversation,
  conversationState,
} from "@/lib/agent/conversations";
import {
  createModelProvider,
  modelConfiguration,
} from "@/lib/agent/providers/provider-factory";
import { runAgent } from "@/lib/agent/orchestrator";
import { proposalAction } from "@/lib/agent/actions";
export const runtime = "nodejs";
export const maxDuration = 120;
const id = z.string().min(1).max(100);
const scopeSchema = z.object({ projectId: id, universeId: id });
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    const scope = scopeSchema.parse({
      projectId: q.get("project"),
      universeId: q.get("universe"),
    });
    return Response.json(
      {
        ...(await conversationState(await sessionStore(), scope)),
        configuration: modelConfiguration(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      { error: "对话范围不存在或无访问权限。" },
      { status: 404 },
    );
  }
}
export async function POST(request: Request) {
  try {
    assertOrigin(request);
    const body = z
      .object({
        op: z.enum(["create", "send", "preview", "confirm", "reject", "edit"]),
        scope: scopeSchema,
        conversationId: id.optional(),
        text: z.string().max(8000).optional(),
        consent: z.boolean().optional(),
        proposalId: id.optional(),
        revision: z.number().int().optional(),
        token: z.string().optional(),
        payload: z.unknown().optional(),
      })
      .strict()
      .parse(JSON.parse((await boundedBody(request, 60000)).toString("utf8")));
    const store = await sessionStore();
    if (body.op === "create")
      return Response.json(await createConversation(store, body.scope));
    if (body.op === "send") {
      if (!body.consent)
        throw new Error(
          "请先确认本次任务相关资料会发送给当前配置的模型服务商。",
        );
      const provider = createModelProvider();
      if (!body.conversationId || !body.text?.trim())
        throw new Error("请选择对话并输入任务。");
      return Response.json({
        runId: await runAgent(
          store,
          body.scope,
          body.conversationId,
          body.text,
          provider,
          request.signal,
        ),
      });
    }
    if (!body.proposalId || body.revision === undefined)
      throw new Error("缺少提案版本。");
    return Response.json(
      await proposalAction(
        store,
        body.scope,
        body.proposalId,
        body.op,
        body.revision,
        body.token,
        body.payload,
      ),
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Agent 请求失败。" },
      { status: 400 },
    );
  }
}
