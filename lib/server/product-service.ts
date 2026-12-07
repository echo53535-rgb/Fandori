import type {
  Project,
  Universe,
  Character,
  Relationship,
  NodePosition,
  OriginalSource,
} from "../domain/entities.ts";
import type { ResolvedCharacterProfile } from "../data/repository.ts";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ProductState } from "../data/product-store.ts";
import { ProductStore } from "../data/product-store.ts";
import {
  requireProject,
  requireUniverse,
  requireSource,
  createProductRepository,
} from "../data/product-repository.ts";
import { resolveProfile } from "../domain/resolve-profile.ts";
import { parseDocument, MAX_UPLOAD_BYTES } from "../sources/parse-document.ts";
const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(150);
const text = z.string().max(20000);
const short = z.string().max(300);
export const productActionSchemas = {
  createStory: z.object({ projectId: id, universeId: id, title: title }),
  createChapter: z.object({
    projectId: id,
    universeId: id,
    storyId: id,
    title: title,
    body: text,
  }),
  updateChapter: z.object({
    projectId: id,
    universeId: id,
    chapterId: id,
    version: z.number().int(),
    title: title,
    body: text,
  }),
  createPlotPoint: z.object({
    projectId: id,
    universeId: id,
    chapterId: id,
    title: title,
    content: text,
  }),
  createProject: z.object({
    name: title,
    type: z.enum(["Fanfiction", "Original Fiction"]),
  }),
  createUniverse: z.object({
    projectId: id,
    name: title,
    kind: z.enum(["Canon", "AU", "General"]),
    premise: text,
    exclusions: text,
  }),
  updateUniverse: z.object({ projectId: id, universeId: id, name: title, premise: text, exclusions: text, before: z.object({name: title, premise: text, exclusions: text}) }),
  createCharacter: z.object({
    projectId: id,
    universeId: id,
    name: title,
    background: text,
    personality: text,
    speech: text,
  }),
  updateProfile: z.object({
    projectId: id,
    universeId: id,
    characterId: id,
    version: z.number().int(),
    name: title,
    background: text,
    personality: text,
    speech: text,
  }),
  joinCharacter: z.object({ projectId: id, universeId: id, characterId: id }),
  saveRelationship: z.object({
    projectId: id,
    universeId: id,
    id: id.optional(),
    version: z.number().int().optional(),
    sourceCharacterId: id,
    targetCharacterId: id,
    type: title,
    direction: z.enum(["directed", "mutual"]),
    description: text,
  }),
  deleteRelationship: z.object({
    projectId: id,
    universeId: id,
    id: id,
    version: z.number().int(),
  }),
  savePositions: z.object({
    projectId: id,
    universeId: id,
    positions: z
      .array(
        z.object({
          characterId: id,
          x: z.number().finite().min(-100000).max(100000),
          y: z.number().finite().min(-100000).max(100000),
        }),
      )
      .max(100),
  }),
  editSource: z.object({
    projectId: id,
    sourceId: id,
    revision: z.number().int(),
    title: title,
    author: short,
    sourceType: short,
    language: short,
    description: text,
  }),
  confirmSource: z.object({
    projectId: id,
    sourceId: id,
    revision: z.number().int(),
  }),
  deleteSource: z.object({
    projectId: id,
    sourceId: id,
    revision: z.number().int(),
    confirmed: z.literal(true),
  }),
  linkSources: z.object({
    projectId: id,
    universeId: id,
    sourceIds: z.array(id).max(100),
  }),
};
export async function applyProductAction(
  store: ProductStore,
  action: unknown,
): Promise<unknown> {
  return store.transaction((s) => mutateProductAction(s, action));
}
export function mutateProductAction(s: ProductState, action: unknown): unknown {
  const base = z.object({ op: z.string(), data: z.unknown() }).parse(action);
  if (!(base.op in productActionSchemas)) throw new Error("不支持此操作。");
  const op = base.op as keyof typeof productActionSchemas;
  const data = productActionSchemas[op].parse(base.data);

  const d = data as Record<string, unknown>;
  const projectId = d.projectId as string;
  const universeId = d.universeId as string;
  if (op !== "createProject") requireProject(s, projectId);
  if (
    [
      "createCharacter",
      "updateProfile",
      "joinCharacter",
      "saveRelationship",
      "deleteRelationship",
      "savePositions",
      "linkSources",
    ].includes(op)
  )
    requireUniverse(s, projectId, universeId);
  switch (op) {
    case "createStory": {
      const d = data as z.infer<typeof productActionSchemas.createStory>;
      requireUniverse(s, d.projectId, d.universeId);
      const story = { id: randomUUID(), ...d, version: 1 };
      s.stories.push(story);
      return story;
    }
    case "createChapter": {
      const d = data as z.infer<typeof productActionSchemas.createChapter>;
      requireUniverse(s, d.projectId, d.universeId);
      if (
        !s.stories.some(
          (x) =>
            x.id === d.storyId &&
            x.projectId === d.projectId &&
            x.universeId === d.universeId,
        )
      )
        throw new Error("Story 不属于当前 Universe。");
      const chapter = {
        id: randomUUID(),
        ...d,
        order: s.chapters.filter((c) => c.storyId === d.storyId).length,
        version: 1,
      };
      s.chapters.push(chapter);
      return chapter;
    }
    case "updateChapter": {
      const d = data as z.infer<typeof productActionSchemas.updateChapter>;
      requireUniverse(s, d.projectId, d.universeId);
      const chapter = s.chapters.find(
        (c) =>
          c.id === d.chapterId &&
          c.projectId === d.projectId &&
          c.universeId === d.universeId,
      );
      if (!chapter || chapter.version !== d.version)
        throw new Error("章节已变化，请重新生成提案。");
      Object.assign(chapter, {
        title: d.title,
        body: d.body,
        version: chapter.version + 1,
      });
      return chapter;
    }
    case "createPlotPoint": {
      const d = data as z.infer<typeof productActionSchemas.createPlotPoint>;
      requireUniverse(s, d.projectId, d.universeId);
      const chapter = s.chapters.find(
        (c) =>
          c.id === d.chapterId &&
          c.projectId === d.projectId &&
          c.universeId === d.universeId,
      );
      if (!chapter) throw new Error("章节不属于当前 Universe。");
      const point = {
        id: randomUUID(),
        ...d,
        storyId: chapter.storyId,
        confirmed: true,
        version: 1,
      };
      s.plotPoints.push(point);
      return point;
    }
    case "createProject": {
      const d = data as z.infer<typeof productActionSchemas.createProject>;
      if (s.projects.length >= 50) throw new Error("最多创建 50 个本地项目。");
      const p = { id: randomUUID(), ...d };
      s.projects.push(p);
      return p;
    }
    case "createUniverse": {
      const d = data as z.infer<typeof productActionSchemas.createUniverse>;
      const u = { id: randomUUID(), ...d, description: "" };
      s.universes.push(u);
      return u;
    }
    case "updateUniverse": {
      const d = data as z.infer<typeof productActionSchemas.updateUniverse>;
      const u = requireUniverse(s, d.projectId, d.universeId);
      if(u.name !== d.before.name || (u.premise ?? "") !== d.before.premise || (u.exclusions ?? "") !== d.before.exclusions) throw new Error("世界设定已变化，请重新打开编辑窗口。你的输入尚未保存。");
      Object.assign(u, {name:d.name, premise:d.premise, exclusions:d.exclusions});
      return u;
    }
    case "createCharacter": {
      const d = data as z.infer<typeof productActionSchemas.createCharacter>;
      if (s.characters.filter((c) => c.projectId === projectId).length >= 100)
        throw new Error("每项目最多 100 个角色。");
      const c = { id: randomUUID(), projectId, name: d.name };
      const b = {
        id: randomUUID(),
        projectId,
        characterId: c.id,
        version: 1,
        fields: {},
      };
      s.characters.push(c);
      s.bases.push(b);
      s.profiles.push({
        id: randomUUID(),
        projectId,
        universeId,
        characterId: c.id,
        baseVersionId: b.id,
        version: 1,
        overrides: {
          identity: { text: d.name, source: "user" },
          background: { text: d.background, source: "user" },
          personality: { text: d.personality, source: "user" },
          speech: { text: d.speech, source: "user" },
        },
        clearedFields: [],
      });
      return c;
    }
    case "joinCharacter": {
      const d = data as z.infer<typeof productActionSchemas.joinCharacter>;
      const c = s.characters.find(
        (c) => c.id === d.characterId && c.projectId === projectId,
      );
      const b = s.bases.find(
        (b) => b.characterId === d.characterId && b.projectId === projectId,
      );
      if (!c || !b) throw new Error("角色不属于当前项目。");
      if (
        s.profiles.some(
          (p) => p.universeId === universeId && p.characterId === c.id,
        )
      )
        throw new Error("角色已加入当前 Universe。");
      s.profiles.push({
        id: randomUUID(),
        projectId,
        universeId,
        characterId: c.id,
        baseVersionId: b.id,
        version: 1,
        overrides: {},
        clearedFields: [],
      });
      return { id: c.id };
    }
    case "updateProfile": {
      const d = data as z.infer<typeof productActionSchemas.updateProfile>;
      const p = s.profiles.find(
        (p) =>
          p.projectId === projectId &&
          p.universeId === universeId &&
          p.characterId === d.characterId,
      );
      if (!p || p.version !== d.version)
        throw new Error("资料已变化，请刷新后重试。");
      p.overrides = {
        ...p.overrides,
        identity: { text: d.name, source: "user" },
        background: { text: d.background, source: "user" },
        personality: { text: d.personality, source: "user" },
        speech: { text: d.speech, source: "user" },
      };
      p.clearedFields = [];
      p.version++;
      return p;
    }
    case "saveRelationship": {
      const d = data as z.infer<typeof productActionSchemas.saveRelationship>;
      if (d.sourceCharacterId === d.targetCharacterId)
        throw new Error("请选择两个不同角色。");
      for (const c of [d.sourceCharacterId, d.targetCharacterId])
        if (
          !s.profiles.some(
            (p) =>
              p.projectId === projectId &&
              p.universeId === universeId &&
              p.characterId === c,
          )
        )
          throw new Error("关系两端必须属于当前 Universe。");
      if (
        s.relationships.some(
          (r) =>
            r.id !== d.id &&
            r.universeId === universeId &&
            r.type === d.type &&
            r.direction === d.direction &&
            ((r.sourceCharacterId === d.sourceCharacterId &&
              r.targetCharacterId === d.targetCharacterId) ||
              (d.direction === "mutual" &&
                r.sourceCharacterId === d.targetCharacterId &&
                r.targetCharacterId === d.sourceCharacterId)),
        )
      )
        throw new Error("相同关系已存在。");
      if (d.id) {
        const r = s.relationships.find(
          (r) =>
            r.id === d.id &&
            r.projectId === projectId &&
            r.universeId === universeId,
        );
        if (!r || r.version !== d.version)
          throw new Error("关系已变化，请刷新后重试。");
        Object.assign(r, d, { version: r.version + 1 });
        return r;
      }
      const r = { ...d, id: randomUUID(), version: 1 };
      s.relationships.push(r);
      return r;
    }
    case "deleteRelationship": {
      const d = data as z.infer<typeof productActionSchemas.deleteRelationship>;
      const r = s.relationships.find(
        (r) =>
          r.id === d.id &&
          r.projectId === projectId &&
          r.universeId === universeId,
      );
      if (!r || r.version !== d.version)
        throw new Error("关系已变化，请刷新。");
      s.relationships = s.relationships.filter((x) => x.id !== r.id);
      return { deleted: true };
    }
    case "savePositions": {
      const d = data as z.infer<typeof productActionSchemas.savePositions>;
      if (
        new Set(d.positions.map((p) => p.characterId)).size !==
        d.positions.length
      )
        throw new Error("重复节点位置。");
      for (const pos of d.positions)
        if (
          !s.profiles.some(
            (p) =>
              p.universeId === universeId &&
              p.projectId === projectId &&
              p.characterId === pos.characterId,
          )
        )
          throw new Error("节点不属于当前 Universe。");
      s.positions[universeId] = d.positions;
      return { saved: true };
    }
    case "editSource": {
      const d = data as z.infer<typeof productActionSchemas.editSource>;
      const source = requireSource(s, projectId, d.sourceId);
      if (source.revision !== d.revision)
        throw new Error("资料已变化，请刷新。");
      Object.assign(source, {
        title: d.title,
        author: d.author,
        sourceType: d.sourceType,
        language: d.language,
        description: d.description,
        revision: source.revision + 1,
      });
      return source;
    }
    case "confirmSource": {
      const d = data as z.infer<typeof productActionSchemas.confirmSource>;
      const source = requireSource(s, projectId, d.sourceId);
      if (source.revision !== d.revision || source.status !== "Ready")
        throw new Error("资料未解析完成或已变化。");
      source.confirmed = true;
      source.revision++;
      return source;
    }
    case "deleteSource": {
      const d = data as z.infer<typeof productActionSchemas.deleteSource>;
      const source = requireSource(s, projectId, d.sourceId);
      if (source.revision !== d.revision)
        throw new Error("资料已变化，请刷新。");
      s.sources = s.sources.filter((x) => x.id !== source.id);
      s.documents = s.documents.filter((x) => x.sourceId !== source.id);
      s.sections = s.sections.filter((x) => x.sourceId !== source.id);
      s.chunks = s.chunks.filter((x) => x.sourceId !== source.id);
      s.universeSources = s.universeSources.filter(
        (x) => x.sourceId !== source.id,
      );
      return { deleted: true };
    }
    case "linkSources": {
      const d = data as z.infer<typeof productActionSchemas.linkSources>;
      for (const sourceId of d.sourceIds) requireSource(s, projectId, sourceId);
      s.universeSources = s.universeSources.filter(
        (x) => x.universeId !== universeId,
      );
      s.universeSources.push(
        ...[...new Set(d.sourceIds)].map((sourceId) => ({
          projectId,
          universeId,
          sourceId,
        })),
      );
      return { saved: true };
    }
  }
}
export type ProductWorkspaceData = {
  revision: number;
  projects: Project[];
  project: Project | null;
  universes: Universe[];
  universe: Universe | null;
  characters: Character[];
  profiles: Record<string, ResolvedCharacterProfile>;
  relationships: Relationship[];
  positions: NodePosition[];
  sources: OriginalSource[];
  sourceIds: string[];
};
export async function readProductWorkspace(
  store: ProductStore,
  projectId?: string,
  universeId?: string,
): Promise<ProductWorkspaceData> {
  const s = await store.read();
  if (!projectId)
    return {
      revision: s.revision,
      projects: s.projects,
      project: null,
      universes: [],
      universe: null,
      characters: [],
      profiles: {},
      relationships: [],
      positions: [],
      sources: [],
      sourceIds: [],
    };
  const project = requireProject(s, projectId);
  const universes = s.universes.filter((u) => u.projectId === projectId);
  const universe = universeId
    ? requireUniverse(s, projectId, universeId)
    : null;
  const members = universe
    ? s.profiles.filter(
        (p) => p.projectId === projectId && p.universeId === universe.id,
      )
    : [];
  const profiles = Object.fromEntries(
    members.map((p) => [
      p.characterId,
      {
        profile: p,
        baseVersion: s.bases.find((b) => b.id === p.baseVersionId)!,
        fields: resolveProfile(p, s.bases),
      },
    ]),
  );
  const repository = createProductRepository(store);
  const relationships = universe
    ? await repository.listRelationships({ projectId, universeId: universe.id })
    : [];
  const positions = universe
    ? await repository.listNodePositions({ projectId, universeId: universe.id })
    : [];
  return {
    revision: s.revision,
    projects: s.projects,
    project,
    universes,
    universe,
    characters: s.characters.filter((c) => c.projectId === projectId),
    profiles,
    relationships,
    positions,
    sources: s.sources.filter((x) => x.projectId === projectId),
    sourceIds: universe
      ? s.universeSources
          .filter(
            (x) => x.universeId === universe.id && x.projectId === projectId,
          )
          .map((x) => x.sourceId)
      : [],
  };
}
export async function uploadSource(
  store: ProductStore,
  projectId: string,
  meta: unknown,
  bytes: Uint8Array,
  fileName: string,
  format: string,
) {
  const metadata = z
    .object({
      title: title,
      author: short,
      sourceType: short,
      language: short,
      description: text,
    })
    .parse(meta);
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES)
    throw new Error("文件或文本须为非空且不超过 5 MB。");
  const source = await store.transaction((s) => {
    requireProject(s, projectId);
    if (s.sources.filter((x) => x.projectId === projectId).length >= 30)
      throw new Error("每项目最多 30 部资料。");
    const source = {
      id: randomUUID(),
      projectId,
      ...metadata,
      status: "Uploaded" as const,
      statusHistory: [
        { status: "Uploaded" as const, at: new Date().toISOString() },
      ],
      confirmed: false,
      revision: 1,
      createdAt: new Date().toISOString(),
    };
    s.sources.push(source);
    s.documents.push({
      id: randomUUID(),
      projectId,
      sourceId: source.id,
      fileName: fileName.slice(0, 200),
      format,
      byteSize: bytes.length,
      contentBase64: Buffer.from(bytes).toString("base64"),
    });
    return source;
  });
  await store.transaction((s) => {
    const sourceRecord = requireSource(s, projectId, source.id);
    sourceRecord.status = "Processing";
    sourceRecord.statusHistory?.push({
      status: "Processing",
      at: new Date().toISOString(),
    });
    sourceRecord.revision++;
  });
  try {
    const parsed = parseDocument(bytes, format);
    await store.transaction((s) => {
      const record = requireSource(s, projectId, source.id);
      for (const section of parsed) {
        const sec = {
          ...section,
          id: randomUUID(),
          projectId,
          sourceId: source.id,
        };
        s.sections.push(sec);
        for (let start = 0; start < sec.text.length; start += 1000) {
          const end = Math.min(start + 1200, sec.text.length);
          s.chunks.push({
            id: randomUUID(),
            projectId,
            sourceId: source.id,
            sectionId: sec.id,
            text: sec.text.slice(start, end),
            startOffset: start,
            endOffset: end,
          });
          if (end === sec.text.length) break;
        }
      }
      record.status = "Ready";
      record.statusHistory?.push({
        status: "Ready",
        at: new Date().toISOString(),
      });
      record.revision++;
    });
  } catch (error) {
    await store.transaction((s) => {
      const record = requireSource(s, projectId, source.id);
      record.status = "Failed";
      record.statusHistory?.push({
        status: "Failed",
        at: new Date().toISOString(),
      });
      record.error = error instanceof Error ? error.message : "解析失败。";
      record.revision++;
    });
  }
  return (await createProductRepository(store).getSourceMetadata(
    { projectId },
    source.id,
  ))!;
}
