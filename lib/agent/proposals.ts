import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ProductState } from "../data/product-store.ts";
import type { AgentScope } from "./contracts.ts";
import { productActionSchemas } from "../server/product-service.ts";
import { contextFingerprint } from "./context-builder.ts";
export const proposalSchema = z
  .object({
    title: z.string().min(1).max(150),
    reason: z.string().min(1).max(3000),
    operation: z.enum([
      "updateProfile",
      "saveRelationship",
      "createPlotPoint",
      "updateChapter",
    ]),
    payload: z.string().max(30000),
    evidenceIds: z.array(z.string()).min(1).max(20),
  })
  .strict();
export function validateProposalAction(
  operation: string,
  payload: unknown,
  scope: AgentScope,
) {
  const schema =
    productActionSchemas[operation as keyof typeof productActionSchemas];
  if (
    !schema ||
    ![
      "updateProfile",
      "saveRelationship",
      "createPlotPoint",
      "updateChapter",
    ].includes(operation)
  )
    throw new Error("该修改不在允许范围。");
  const input = z.record(z.string(), z.unknown()).parse(payload);
  if ("projectId" in input || "universeId" in input)
    throw new Error("提案不能自行指定项目或 Universe。");
  const data = schema.parse({ ...input, ...scope }) as Record<string, unknown>;
  return { op: operation, data };
}
export function checkTarget(
  s: ProductState,
  action: { op: string; data: Record<string, unknown> },
  scope: AgentScope,
) {
  const d = action.data;
  if (
    action.op === "updateProfile" &&
    !s.profiles.some(
      (p) =>
        p.characterId === d.characterId &&
        p.projectId === scope.projectId &&
        p.universeId === scope.universeId &&
        p.version === d.version,
    )
  )
    throw new Error("角色不存在或版本已变化。");
  if (action.op === "saveRelationship") {
    for (const id of [d.sourceCharacterId, d.targetCharacterId])
      if (
        !s.profiles.some(
          (p) =>
            p.characterId === id &&
            p.projectId === scope.projectId &&
            p.universeId === scope.universeId,
        )
      )
        throw new Error("关系角色不属于当前 Universe。");
    if (
      d.id &&
      !s.relationships.some(
        (r) =>
          r.id === d.id &&
          r.projectId === scope.projectId &&
          r.universeId === scope.universeId &&
          r.version === d.version,
      )
    )
      throw new Error("关系不存在或已变化。");
  }
  if (
    ["createPlotPoint", "updateChapter"].includes(action.op) &&
    !s.chapters.some(
      (c) =>
        c.id === d.chapterId &&
        c.projectId === scope.projectId &&
        c.universeId === scope.universeId &&
        (action.op !== "updateChapter" || c.version === d.version),
    )
  )
    throw new Error("章节不存在或版本已变化。");
}
export function createProposal(s: ProductState, runId: string, raw: unknown) {
  const input = proposalSchema.parse(raw);
  const run = s.runs.find((r) => r.id === runId && r.status === "Running");
  if (!run) throw new Error("任务不在运行。");
  for (const id of input.evidenceIds)
    if (
      !run.tools.some(
        (t) =>
          (t.id === id &&
            t.status === "Completed" &&
            t.name.startsWith("get_")) ||
          (t.id === id &&
            t.status === "Completed" &&
            ["list_characters", "list_sources", "search_source"].includes(
              t.name,
            )),
      )
    )
      throw new Error("提案引用未读取的资料。");
  const action = validateProposalAction(
    input.operation,
    JSON.parse(input.payload),
    run.scope,
  );
  checkTarget(s, action, run.scope);
  if (run.fingerprint !== contextFingerprint(s, run.scope))
    throw new Error("上下文已变化，请重新运行任务。");
  const proposal = {
    id: randomUUID(),
    conversationId: run.conversationId,
    runId,
    scope: run.scope,
    revision: 1,
    title: input.title,
    reason: input.reason,
    action,
    status: "Pending" as const,
    fingerprint: contextFingerprint(s, run.scope),
    createdAt: new Date().toISOString(),
  };
  s.proposals.push(proposal);
  return proposal;
}
