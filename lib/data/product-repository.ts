import type {
  ReadRepository,
  SourceReadRepository,
  RelationshipReadRepository,
  ProjectScope,
  UniverseScope,
} from "./repository.ts";
import { ProductStore, type ProductState } from "./product-store.ts";
import { resolveProfile } from "../domain/resolve-profile.ts";
import type { SourceReference } from "../domain/entities.ts";
export function requireProject(s: ProductState, id: string) {
  const p = s.projects.find((p) => p.id === id);
  if (!p) throw new Error("项目不存在或无访问权限。");
  return p;
}
export function requireUniverse(
  s: ProductState,
  projectId: string,
  id: string,
) {
  requireProject(s, projectId);
  const u = s.universes.find((u) => u.id === id && u.projectId === projectId);
  if (!u) throw new Error("Universe 不属于当前项目。");
  return u;
}
export function requireSource(s: ProductState, projectId: string, id: string) {
  requireProject(s, projectId);
  const source = s.sources.find(
    (x) => x.id === id && x.projectId === projectId,
  );
  if (!source) throw new Error("原著资料不存在或不属于当前项目。");
  return source;
}
function reference(s: ProductState, chunkId: string): SourceReference | null {
  const c = s.chunks.find((c) => c.id === chunkId);
  if (!c) return null;
  const section = s.sections.find((x) => x.id === c.sectionId);
  const source = s.sources.find((x) => x.id === c.sourceId);
  if (!section || !source) return null;
  return {
    id: c.id,
    chunkId: c.id,
    projectId: c.projectId,
    sourceId: c.sourceId,
    sectionId: c.sectionId,
    sourceTitle: source.title,
    sectionTitle: section.title,
    pageNumber: section.pageNumber,
    relevantContext: c.text.slice(0, 400),
  };
}
export function createProductRepository(
  store: ProductStore,
): ReadRepository & SourceReadRepository & RelationshipReadRepository {
  const exists = (s: ProductState, scope: ProjectScope) =>
    s.projects.some((p) => p.id === scope.projectId);
  const world = (s: ProductState, scope: UniverseScope) =>
    exists(s, scope) &&
    s.universes.some(
      (u) => u.projectId === scope.projectId && u.id === scope.universeId,
    );
  return {
    async listRelationships(scope) {
      const s = await store.read();
      return world(s, scope)
        ? s.relationships.filter(
            (r) =>
              r.projectId === scope.projectId &&
              r.universeId === scope.universeId,
          )
        : [];
    },
    async listNodePositions(scope) {
      const s = await store.read();
      return world(s, scope) ? (s.positions[scope.universeId] ?? []) : [];
    },
    async getProject(scope) {
      const s = await store.read();
      return s.projects.find((p) => p.id === scope.projectId) ?? null;
    },
    async listProjectSources() {
      return [];
    },
    async listUniverses(scope) {
      const s = await store.read();
      return exists(s, scope)
        ? s.universes.filter((u) => u.projectId === scope.projectId)
        : [];
    },
    async getUniverse(scope) {
      const s = await store.read();
      return world(s, scope)
        ? (s.universes.find((u) => u.id === scope.universeId) ?? null)
        : null;
    },
    async listCharacters(scope) {
      const s = await store.read();
      return exists(s, scope)
        ? s.characters.filter((c) => c.projectId === scope.projectId)
        : [];
    },
    async listCharacterProfiles(scope) {
      const s = await store.read();
      return world(s, scope)
        ? s.profiles.filter(
            (p) =>
              p.projectId === scope.projectId &&
              p.universeId === scope.universeId,
          )
        : [];
    },
    async getCharacterProfile(scope, id) {
      const s = await store.read();
      return world(s, scope)
        ? (s.profiles.find(
            (p) =>
              p.projectId === scope.projectId &&
              p.universeId === scope.universeId &&
              p.characterId === id,
          ) ?? null)
        : null;
    },
    async getBaseVersion(scope, id) {
      const s = await store.read();
      return exists(s, scope)
        ? (s.bases.find(
            (b) => b.projectId === scope.projectId && b.id === id,
          ) ?? null)
        : null;
    },
    async getResolvedCharacterProfile(scope, id) {
      const s = await store.read();
      if (!world(s, scope)) return null;
      const p = s.profiles.find(
        (p) =>
          p.projectId === scope.projectId &&
          p.universeId === scope.universeId &&
          p.characterId === id,
      );
      if (!p) return null;
      const fields = resolveProfile(p, s.bases);
      return {
        profile: p,
        baseVersion: s.bases.find((b) => b.id === p.baseVersionId)!,
        fields,
      };
    },
    async listSources(scope) {
      const s = await store.read();
      return exists(s, scope)
        ? s.sources.filter((x) => x.projectId === scope.projectId)
        : [];
    },
    async getSourceMetadata(scope, id) {
      const s = await store.read();
      return exists(s, scope)
        ? (s.sources.find(
            (x) => x.projectId === scope.projectId && x.id === id,
          ) ?? null)
        : null;
    },
    async searchSource(scope, id, query) {
      const s = await store.read();
      if (!exists(s, scope)) return [];
      const source = s.sources.find(
        (x) => x.projectId === scope.projectId && x.id === id,
      );
      if (!source || source.status !== "Ready" || !source.confirmed) return [];
      const q = query.trim().toLocaleLowerCase();
      if (!q || q.length > 200) return [];
      return s.chunks
        .filter(
          (c) =>
            c.projectId === scope.projectId &&
            c.sourceId === id &&
            c.text.toLocaleLowerCase().includes(q),
        )
        .slice(0, 20)
        .map((c) => {
          const ref = reference(s, c.id)!;
          const index = c.text.toLocaleLowerCase().indexOf(q);
          const start = Math.max(0, index - 120);
          return { ...ref, relevantContext: c.text.slice(start, start + 400) };
        });
    },
    async getSourceSection(scope, id, sectionId) {
      const s = await store.read();
      if (!exists(s, scope)) return null;
      return (
        s.sections.find(
          (x) =>
            x.projectId === scope.projectId &&
            x.sourceId === id &&
            x.id === sectionId,
        ) ?? null
      );
    },
    async getSourceReference(scope, id, refId) {
      const s = await store.read();
      if (!exists(s, scope)) return null;
      const c = s.chunks.find(
        (c) =>
          c.projectId === scope.projectId &&
          c.sourceId === id &&
          c.id === refId,
      );
      return c ? reference(s, c.id) : null;
    },
  };
}
