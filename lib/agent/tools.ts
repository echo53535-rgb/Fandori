import "server-only";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import {
  createProductRepository,
  requireSource,
} from "../data/product-repository.ts";
import { ProductStore } from "../data/product-store.ts";
import { contextFingerprint } from "./context-builder.ts";
import { proposalSchema, createProposal } from "./proposals.ts";
import type { AgentRun } from "./contracts.ts";
const empty = z.object({}).strict();
const identifier = z.string().min(1).max(100);
export const toolRegistry = {
  get_universe_context: {
    description: "读取当前 Universe 的真实前提和排除信息。",
    schema: empty,
  },
  get_source_metadata: {
    description: "读取当前项目原著元数据，明确解析和确认状态，不读取全文。",
    schema: z.object({ sourceId: identifier }).strict(),
  },
  get_confirmed_decisions: {
    description: "读取当前 Universe 已确认剧情节点与用户确认日志。",
    schema: empty,
  },
  get_project_context: {
    description:
      "查询当前项目和当前 Universe 的前提、资料边界，不读取其他项目。",
    schema: empty,
  },
  list_characters: {
    description: "列出当前 Universe 的角色 ID 和名称，供之后查询 Profile。",
    schema: empty,
  },
  get_character_profile: {
    description: "读取当前 Universe 角色的有效资料与固定基础版本。",
    schema: z.object({ characterId: identifier }).strict(),
  },
  get_relationships: {
    description: "查询当前 Universe 的关系、方向和说明。",
    schema: empty,
  },
  list_sources: {
    description: "列出当前项目原著的解析/确认状态及是否关联当前 Universe。",
    schema: empty,
  },
  search_source: {
    description:
      "关键词查询当前 Universe 已关联、Ready 且已确认的原著；返回真实章节短引用。",
    schema: z
      .object({ sourceId: identifier, query: z.string().min(1).max(200) })
      .strict(),
  },
  get_source_section: {
    description: "读取已关联且确认的原著具体文本段，最多 6000 字符并标记截断。",
    schema: z.object({ sourceId: identifier, sectionId: identifier }).strict(),
  },
  get_source_reference: {
    description: "获取已关联且确认原著的真实引用位置。",
    schema: z
      .object({ sourceId: identifier, referenceId: identifier })
      .strict(),
  },
  get_story_chapters: {
    description:
      "列出当前 Universe 的故事、章节、正文与确认剧情；没有资料时如实返回空。",
    schema: empty,
  },
  create_analysis_report: {
    description: "根据已读取证据创建临时 Canvas 分析报告，不修改正式设定。",
    schema: z
      .object({
        kind: z.enum([
          "Character Analysis",
          "Consistency Report",
          "Chapter Outline",
        ]),
        title: z.string().min(1).max(150),
        content: z.string().min(1).max(12000),
        evidenceIds: z.array(identifier).min(1).max(20),
      })
      .strict(),
  },
  show_relationship_map: {
    description: "在 Canvas 展示当前 Universe 的真实关系图，不创建或修改关系。",
    schema: empty,
  },
  create_modification_proposal: {
    description:
      "创建待用户预览确认的修改建议，绝不直接保存。operation 可为 updateProfile/saveRelationship/createPlotPoint/updateChapter。payload 为 JSON：updateProfile 包含 characterId,version,name,background,personality,speech；saveRelationship 包含 sourceCharacterId,targetCharacterId,type,direction(directed/mutual),description，可选 id/version；createPlotPoint 包含 chapterId,title,content；updateChapter 包含 chapterId,version,title,body。不要传 projectId/universeId。",
    schema: proposalSchema,
  },
};
export type ToolName = keyof typeof toolRegistry;
export function modelTools() {
  return Object.entries(toolRegistry).map(([name, tool]) => {
    const schema = z.toJSONSchema(tool.schema);
    delete schema.$schema;
    schema.required ??= [];
    return {
      type: "function" as const,
      name,
      description: tool.description,
      parameters: schema,
      strict: true,
    };
  });
}
export async function executeTool(
  store: ProductStore,
  run: AgentRun,
  call: { name: string; arguments: string },
) {
  const tool = toolRegistry[call.name as ToolName];
  if (!tool) throw new Error("工具不在允许列表，不能执行正式写入。");
  const args = tool.schema.parse(JSON.parse(call.arguments)) as Record<
    string,
    string
  >;
  const scope = run.scope,
    repo = createProductRepository(store),
    s = await store.read();
  const active = s.runs.find(
    (r) => r.id === run.id && r.conversationId === run.conversationId,
  );
  if (
    !active ||
    active.status !== "Running" ||
    active.scope.projectId !== scope.projectId ||
    active.scope.universeId !== scope.universeId
  )
    throw new Error("工具只能由当前运行中的任务调用。");
  if (active.fingerprint !== contextFingerprint(s, scope))
    throw new Error("任务上下文已变化。");
  const artifact = (
    kind: import("./contracts.ts").CanvasArtifact["kind"],
    title: string,
    content: string,
    evidenceIds: string[],
    references?: unknown[],
  ) =>
    store.transaction((state) => {
      const a = {
        id: randomUUID(),
        conversationId: run.conversationId,
        runId: run.id,
        kind,
        title,
        content,
        evidenceIds,
        references,
      };
      state.artifacts.push(a);
      return { artifactId: a.id };
    });
  function sourceAccess(id: string) {
    const source = requireSource(s, scope.projectId, id);
    if (
      source.status !== "Ready" ||
      !source.confirmed ||
      !s.universeSources.some(
        (link) =>
          link.sourceId === id &&
          link.universeId === scope.universeId &&
          link.projectId === scope.projectId,
      )
    )
      throw new Error("原著未确认或未关联当前 Universe。");
  }
  switch (call.name) {
    case "get_universe_context":
      return await repo.getUniverse(scope);
    case "get_source_metadata": {
      const source = await repo.getSourceMetadata(scope, args.sourceId);
      if (!source) throw new Error("原著资料不属于当前项目。");
      return source;
    }
    case "get_confirmed_decisions":
      return {
        plotPoints: s.plotPoints.filter(
          (p) =>
            p.projectId === scope.projectId &&
            p.universeId === scope.universeId &&
            p.confirmed,
        ),
        decisions: s.decisions.filter(
          (d) =>
            d.projectId === scope.projectId &&
            d.universeId === scope.universeId,
        ),
      };
    case "get_project_context":
      return {
        project: await repo.getProject(scope),
        universe: await repo.getUniverse(scope),
      };
    case "list_characters": {
      const members = await repo.listCharacterProfiles(scope);
      const ids = new Set(members.map((p) => p.characterId));
      return (await repo.listCharacters(scope)).filter((c) => ids.has(c.id));
    }
    case "get_character_profile": {
      const profile = await repo.getResolvedCharacterProfile(
        scope,
        args.characterId,
      );
      if (!profile) throw new Error("当前 Universe 中没有该角色。");
      return profile;
    }
    case "get_relationships":
      return await repo.listRelationships(scope);
    case "list_sources":
      return (await repo.listSources(scope)).map((source) => ({
        ...source,
        applicable: s.universeSources.some(
          (link) =>
            link.sourceId === source.id && link.universeId === scope.universeId,
        ),
      }));
    case "search_source": {
      sourceAccess(args.sourceId);
      const references = (
        await repo.searchSource(scope, args.sourceId, args.query)
      ).slice(0, 5);
      await artifact(
        "Source References",
        "原著查询：" + args.query,
        "检索返回 " + references.length + " 条真实引用。",
        [],
        references,
      );
      return references;
    }
    case "get_source_section": {
      sourceAccess(args.sourceId);
      const section = await repo.getSourceSection(
        scope,
        args.sourceId,
        args.sectionId,
      );
      if (!section) throw new Error("原著段落不存在。");
      return {
        ...section,
        text: section.text.slice(0, 6000),
        truncated: section.text.length > 6000,
      };
    }
    case "get_source_reference": {
      sourceAccess(args.sourceId);
      const ref = await repo.getSourceReference(
        scope,
        args.sourceId,
        args.referenceId,
      );
      if (!ref) throw new Error("引用不存在。");
      return ref;
    }
    case "get_story_chapters":
      return {
        stories: s.stories.filter(
          (x) =>
            x.projectId === scope.projectId &&
            x.universeId === scope.universeId,
        ),
        chapters: s.chapters
          .filter(
            (x) =>
              x.projectId === scope.projectId &&
              x.universeId === scope.universeId,
          )
          .sort((a, b) => a.order - b.order)
          .map((c) => ({
            ...c,
            body: c.body.slice(0, 4000),
            truncated: c.body.length > 4000,
          })),
        plotPoints: s.plotPoints.filter(
          (x) =>
            x.projectId === scope.projectId &&
            x.universeId === scope.universeId &&
            x.confirmed,
        ),
      };
    case "show_relationship_map": {
      const members = await repo.listCharacterProfiles(scope);
      const ids = new Set(members.map((p) => p.characterId));
      const characters = (await repo.listCharacters(scope)).filter((c) =>
        ids.has(c.id),
      );
      const relationships = await repo.listRelationships(scope);
      const positions = await repo.listNodePositions(scope);
      return artifact(
        "Relationship Map",
        "当前 Universe 的人物关系",
        "本次工具读取的关系快照，不修改关系。",
        [],
        [{ characters, relationships, positions }],
      );
    }
    case "create_analysis_report": {
      const d = toolRegistry.create_analysis_report.schema.parse(args);
      for (const id of d.evidenceIds)
        if (
          !s.runs
            .find((r) => r.id === run.id)
            ?.tools.some(
              (t) =>
                t.id === id &&
                t.status === "Completed" &&
                !t.name.startsWith("create_") &&
                t.name !== "show_relationship_map",
            )
        )
          throw new Error("报告引用了未成功读取的证据。");
      return artifact(d.kind, d.title, d.content, d.evidenceIds);
    }
    case "create_modification_proposal": {
      return store.transaction((state) => {
        const p = createProposal(state, run.id, args);
        state.artifacts.push({
          id: randomUUID(),
          conversationId: run.conversationId,
          runId: run.id,
          kind: "Plot Proposal",
          title: p.title,
          content: p.reason,
          evidenceIds: proposalSchema.parse(args).evidenceIds,
          references: [{ proposalId: p.id }],
        });
        return { proposalId: p.id, status: p.status };
      });
    }
    default:
      throw new Error("未知工具。");
  }
}
