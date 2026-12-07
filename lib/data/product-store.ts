import type {
  Conversation,
  AgentMessage,
  AgentRun,
  CanvasArtifact,
  Proposal,
} from "../agent/contracts.ts";
import { mkdir, readFile, writeFile, rename, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type {
  Project,
  Universe,
  Character,
  CharacterProfile,
  BaseVersion,
  Relationship,
  NodePosition,
  OriginalSource,
  SourceDocument,
  SourceSection,
  SourceChunk,
  UniverseSource,
} from "../domain/entities.ts";
export type ProductState = {
  conversations: Conversation[];
  messages: AgentMessage[];
  runs: AgentRun[];
  artifacts: CanvasArtifact[];
  proposals: Proposal[];
  stories: {
    id: string;
    projectId: string;
    universeId: string;
    title: string;
    version: number;
  }[];
  chapters: {
    id: string;
    storyId: string;
    projectId: string;
    universeId: string;
    title: string;
    order: number;
    body: string;
    version: number;
  }[];
  plotPoints: {
    id: string;
    projectId: string;
    universeId: string;
    storyId: string;
    chapterId: string;
    title: string;
    content: string;
    confirmed: boolean;
    version: number;
  }[];
  decisions: {
    id: string;
    plotPointId: string;
    proposalId: string;
    confirmedAt: string;
    projectId: string;
    universeId: string;
  }[];
  schema: 1;
  revision: number;
  projects: Project[];
  universes: Universe[];
  characters: Character[];
  profiles: CharacterProfile[];
  bases: BaseVersion[];
  relationships: Relationship[];
  positions: Record<string, NodePosition[]>;
  sources: OriginalSource[];
  documents: SourceDocument[];
  sections: SourceSection[];
  chunks: SourceChunk[];
  universeSources: UniverseSource[];
};
export function emptyState(): ProductState {
  return {
    conversations: [],
    messages: [],
    runs: [],
    artifacts: [],
    proposals: [],
    stories: [],
    chapters: [],
    plotPoints: [],
    decisions: [],
    schema: 1,
    revision: 0,
    projects: [],
    universes: [],
    characters: [],
    profiles: [],
    bases: [],
    relationships: [],
    positions: {},
    sources: [],
    documents: [],
    sections: [],
    chunks: [],
    universeSources: [],
  };
}
const globalLocks = globalThis as typeof globalThis & {
  fandoriStoreLocks?: Map<string, Promise<unknown>>;
};
const locks = (globalLocks.fandoriStoreLocks ??= new Map());
/** Local single-process persistence, never a public directory. Per-browser capability
 * isolates records; not account authentication or production multi-instance storage.
 */
export class ProductStore {
  private file: string;
  constructor(token: string, root = resolve(process.cwd(), ".data/product")) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Invalid session");
    this.file = join(
      root,
      createHash("sha256").update(token).digest("hex") + ".json",
    );
  }
  async read(): Promise<ProductState> {
    try {
      const state = JSON.parse(
        await readFile(this.file, "utf8"),
      ) as ProductState;
      if (state.schema !== 1 || !Array.isArray(state.projects))
        throw new Error("Unsupported store schema");
      for (const key of [
        "conversations",
        "messages",
        "runs",
        "artifacts",
        "proposals",
        "stories",
        "chapters",
        "plotPoints",
        "decisions",
      ] as const)
        state[key] ??= [];
      return state;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return emptyState();
      throw error;
    }
  }
  async transaction<T>(
    fn: (state: ProductState) => T | Promise<T>,
  ): Promise<T> {
    const previous = locks.get(this.file) ?? Promise.resolve();
    const task = previous
      .catch(() => {})
      .then(async () => {
        const state = await this.read();
        const result = await fn(state);
        state.revision++;
        const json = JSON.stringify(state);
        if (Buffer.byteLength(json) > 50 * 1024 * 1024)
          throw new Error(
            "本地资料空间已达到 50 MB 上限，请删除不需要的资料。",
          );
        await mkdir(resolve(this.file, ".."), { recursive: true, mode: 0o700 });
        const temp = this.file + "." + randomUUID() + ".tmp";
        try {
          await writeFile(temp, json, { encoding: "utf8", mode: 0o600 });
          await rename(temp, this.file);
        } finally {
          await unlink(temp).catch(() => {});
        }
        return structuredClone(result);
      });
    locks.set(this.file, task);
    try {
      return await task;
    } finally {
      if (locks.get(this.file) === task) locks.delete(this.file);
    }
  }
}
