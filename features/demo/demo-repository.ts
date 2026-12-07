import type {ReadRepository, ProjectScope, UniverseScope} from "../../lib/data/repository.ts";
import type {Project, ProjectSource, Universe, Character, BaseVersion, CharacterProfile} from "../../lib/domain/entities.ts";
import {resolveProfile} from "../../lib/domain/resolve-profile.ts";
import {demoProject, demoUniverses, demoCharacters, demoBaseVersions, demoProfiles} from "./demo-data.ts";

/** Maps the existing seed to domain records, leaving visual metadata in Demo.
 * Each instance and each read is detached from the exported seed arrays.
 * This adapter is read-only in-memory data, NOT persistent storage or security.
 */
export function createDemoRepository(): ReadRepository {
  const project: Project = {id: demoProject.id, name: demoProject.name, type: demoProject.type};
  const sources: ProjectSource[] = [{id: "aot-tv-season-1", projectId: project.id, name: demoProject.source, author: demoProject.author, version: demoProject.version, reference: demoProject.reference}];
  const universes: Universe[] = demoUniverses.map(({id, projectId, name, kind, description, premise, exclusions}) => ({id, projectId, name, kind, description, premise, exclusions}));
  const characters: Character[] = demoCharacters.map(({id, projectId, name, romanized}) => ({id, projectId, name, romanized}));
  const bases: BaseVersion[] = structuredClone(demoBaseVersions);
  const profiles: CharacterProfile[] = structuredClone(demoProfiles);
  const clone = <T,>(value: T): T => structuredClone(value);
  const inProject = (scope: ProjectScope) => scope.projectId === project.id;
  const inUniverse = (scope: UniverseScope) => inProject(scope) && universes.some(u => u.id === scope.universeId && u.projectId === scope.projectId);
  const findProfile = (scope: UniverseScope, characterId: string) => inUniverse(scope) ? profiles.find(p => p.projectId === scope.projectId && p.universeId === scope.universeId && p.characterId === characterId) ?? null : null;
  return {
    async getProject(scope) { return inProject(scope) ? clone(project) : null; },
    async listProjectSources(scope) { return inProject(scope) ? clone(sources) : []; },
    async listUniverses(scope) { return inProject(scope) ? clone(universes) : []; },
    async getUniverse(scope) { return inUniverse(scope) ? clone(universes.find(u => u.id === scope.universeId)!) : null; },
    async listCharacters(scope) { return inProject(scope) ? clone(characters) : []; },
    async listCharacterProfiles(scope) { return inUniverse(scope) ? clone(profiles.filter(p => p.projectId === scope.projectId && p.universeId === scope.universeId)) : []; },
    async getCharacterProfile(scope, characterId) { return clone(findProfile(scope, characterId)); },
    async getBaseVersion(scope, id) { return inProject(scope) ? clone(bases.find(b => b.id === id && b.projectId === scope.projectId) ?? null) : null; },
    async getResolvedCharacterProfile(scope, characterId) {
      const profile = findProfile(scope, characterId);
      if (!profile) return null;
      const fields = resolveProfile(profile, bases);
      const baseVersion = bases.find(b => b.id === profile.baseVersionId)!;
      return clone({profile, baseVersion, fields});
    }
  };
}
