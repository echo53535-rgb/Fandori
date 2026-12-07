import type {
  Project,
  ProjectSource,
  Universe,
  Character,
  BaseVersion,
  CharacterProfile,
  EffectiveProfile,
  ProjectId,
  UniverseId,
  CharacterId,
} from "../domain/entities.ts";

/** Query scope is a data boundary, not authentication. Server authorization is
 * required before constructing a scope from an HTTP request in a future phase.
 */
export type ProjectScope = { projectId: ProjectId };
export type UniverseScope = ProjectScope & { universeId: UniverseId };
export type ResolvedCharacterProfile = {
  profile: CharacterProfile;
  baseVersion: BaseVersion;
  fields: EffectiveProfile;
};

/** Read-only asynchronous contract shared by UI application services and future
 * Agent Tools. Adapters must return detached records; null means absent in scope.
 * Storage failures/inconsistent records throw, rather than pretending data is absent.
 * No writes, Proposal, Actor or model provider belongs in this first contract.
 */
export interface ReadRepository {
  getProject(scope: ProjectScope): Promise<Project | null>;
  listProjectSources(scope: ProjectScope): Promise<ProjectSource[]>;
  listUniverses(scope: ProjectScope): Promise<Universe[]>;
  getUniverse(scope: UniverseScope): Promise<Universe | null>;
  listCharacters(scope: ProjectScope): Promise<Character[]>;
  listCharacterProfiles(scope: UniverseScope): Promise<CharacterProfile[]>;
  getCharacterProfile(
    scope: UniverseScope,
    characterId: CharacterId,
  ): Promise<CharacterProfile | null>;
  getBaseVersion(
    scope: ProjectScope,
    baseVersionId: string,
  ): Promise<BaseVersion | null>;
  getResolvedCharacterProfile(
    scope: UniverseScope,
    characterId: CharacterId,
  ): Promise<ResolvedCharacterProfile | null>;
}

/** Extended source contract: same project boundaries as ReadRepository.
 * Implementations must authorize scope before use. Search only confirmed Ready sources.
 */
export interface SourceReadRepository {
  listSources(
    scope: ProjectScope,
  ): Promise<import("../domain/entities.ts").OriginalSource[]>;
  getSourceMetadata(
    scope: ProjectScope,
    sourceId: string,
  ): Promise<import("../domain/entities.ts").OriginalSource | null>;
  searchSource(
    scope: ProjectScope,
    sourceId: string,
    query: string,
  ): Promise<import("../domain/entities.ts").SourceReference[]>;
  getSourceSection(
    scope: ProjectScope,
    sourceId: string,
    sectionId: string,
  ): Promise<import("../domain/entities.ts").SourceSection | null>;
  getSourceReference(
    scope: ProjectScope,
    sourceId: string,
    referenceId: string,
  ): Promise<import("../domain/entities.ts").SourceReference | null>;
}

export interface RelationshipReadRepository {
  listRelationships(
    scope: UniverseScope,
  ): Promise<import("../domain/entities.ts").Relationship[]>;
  listNodePositions(
    scope: UniverseScope,
  ): Promise<import("../domain/entities.ts").NodePosition[]>;
}
