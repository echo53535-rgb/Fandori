import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { ProductStore } from "../data/product-store.ts";
import { mutateProductAction } from "../server/product-service.ts";
import { contextFingerprint } from "./context-builder.ts";
import { validateProposalAction, checkTarget } from "./proposals.ts";
import type { AgentScope } from "./contracts.ts";
export async function proposalAction(
  store: ProductStore,
  scope: AgentScope,
  proposalId: string,
  op: "preview" | "confirm" | "reject" | "edit",
  revision: number,
  token?: string,
  payload?: unknown,
) {
  return store.transaction((s) => {
    const p = s.proposals.find(
      (p) =>
        p.id === proposalId &&
        p.scope.projectId === scope.projectId &&
        p.scope.universeId === scope.universeId,
    );
    if (!p) throw new Error("提案不存在或无访问权限。");
    if (p.status === "Applied" && op === "confirm" && p.revision === revision)
      return { result: p.result, alreadyApplied: true };
    if (p.status !== "Pending" || p.revision !== revision)
      throw new Error("提案已处理或版本已变化。");
    if (op === "reject") {
      p.status = "Rejected";
      delete p.previewHash;
      return { status: p.status };
    }
    if (p.fingerprint !== contextFingerprint(s, scope))
      throw new Error("项目资料已变化，请重新分析并生成提案。");
    if (op === "edit") {
      const raw = payload as { title?: string; data?: unknown };
      if (
        typeof raw.title !== "string" ||
        !raw.title.trim() ||
        raw.title.length > 150
      )
        throw new Error("请填写有效标题。");
      const fields = raw.data;
      const action = validateProposalAction(p.action.op, fields, scope);
      checkTarget(s, action, scope);
      p.history ??= [];
      p.history.push({
        revision: p.revision,
        title: p.title,
        action: structuredClone(p.action),
      });
      p.title = raw.title;
      p.action = action;
      p.revision++;
      delete p.previewHash;
      return { revision: p.revision };
    }
    if (op === "preview") {
      const previewToken = randomBytes(32).toString("hex");
      p.previewHash = createHash("sha256").update(previewToken).digest("hex");
      p.previewExpires = Date.now() + 5 * 60 * 1000;
      const d = p.action.data;
      const before =
        p.action.op === "updateProfile"
          ? s.profiles.find(
              (x) =>
                x.characterId === d.characterId &&
                x.universeId === scope.universeId,
            )
          : p.action.op === "updateChapter"
            ? s.chapters.find((x) => x.id === d.chapterId)
            : p.action.op === "saveRelationship" && d.id
              ? s.relationships.find((x) => x.id === d.id)
              : null;
      return {
        proposalId: p.id,
        revision: p.revision,
        token: previewToken,
        before,
        after: p.action,
        scope: p.scope,
      };
    }
    if (
      !token ||
      !p.previewHash ||
      Date.now() > (p.previewExpires ?? 0) ||
      createHash("sha256").update(token).digest("hex") !== p.previewHash
    )
      throw new Error("预览已失效，请重新预览后确认。");
    checkTarget(s, p.action, scope);
    p.result = mutateProductAction(s, p.action);
    p.status = "Applied";
    delete p.previewHash;
    if (p.action.op === "createPlotPoint")
      s.decisions.push({
        id: randomBytes(12).toString("hex"),
        plotPointId: (p.result as { id: string }).id,
        proposalId: p.id,
        confirmedAt: new Date().toISOString(),
        ...scope,
      });
    return { result: p.result, status: p.status };
  });
}
