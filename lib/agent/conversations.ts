import "server-only";
import { randomUUID } from "node:crypto";
import { ProductStore } from "../data/product-store.ts";
import { requireUniverse } from "../data/product-repository.ts";
import type { AgentScope } from "./contracts.ts";
export async function createConversation(
  store: ProductStore,
  scope: AgentScope,
) {
  return store.transaction((s) => {
    requireUniverse(s, scope.projectId, scope.universeId);
    if (s.conversations.length >= 100)
      throw new Error("本地对话数量达到 100 上限。");
    const c = {
      id: randomUUID(),
      ...scope,
      title: "新对话",
      createdAt: new Date().toISOString(),
    };
    s.conversations.push(c);
    return c;
  });
}
export async function conversationState(
  store: ProductStore,
  scope: AgentScope,
) {
  return store.transaction((s) => {
    requireUniverse(s, scope.projectId, scope.universeId);
    const conversations = s.conversations.filter(
      (c) =>
        c.projectId === scope.projectId && c.universeId === scope.universeId,
    );
    const ids = new Set(conversations.map((c) => c.id));
    for (const run of s.runs)
      if (
        ids.has(run.conversationId) &&
        run.status === "Running" &&
        Date.now() - Date.parse(run.startedAt) > 180000
      ) {
        run.status = "Failed";
        run.error = "任务被中断或已超时，请重新发送。";
        run.finishedAt = new Date().toISOString();
      }
    return {
      conversations,
      messages: s.messages.filter((m) => ids.has(m.conversationId)),
      runs: s.runs.filter((r) => ids.has(r.conversationId)),
      artifacts: s.artifacts.filter((a) => ids.has(a.conversationId)),
      proposals: s.proposals
        .filter((p) => ids.has(p.conversationId))
        .map(({ previewHash, ...p }) => {
          void previewHash;
          return p;
        }),
    };
  });
}
