import type {ReadRepository, ResolvedCharacterProfile} from "../../lib/data/repository.ts";
import type {Project, ProjectSource, Universe, Character} from "../../lib/domain/entities.ts";

export const canvasViews = ["overview", "character", "universes", "world", "relationships", "stories"] as const;
export type CanvasView = (typeof canvasViews)[number];
export function isCanvasView(value: string): value is CanvasView { return canvasViews.some(view => view === value); }
export type WorkspaceSnapshot = {
  project: Project; sources: ProjectSource[]; universes: Universe[]; universe: Universe;
  characters: Character[]; profiles: Record<string, ResolvedCharacterProfile>;
};
/** Application read boundary. No Demo imports and no Agent behavior.
 * UI and future tool services can share the same injected Repository.
 */
export async function loadWorkspace(repository: ReadRepository, projectId: string, universeId: string): Promise<WorkspaceSnapshot | null> {
  const scope = {projectId};
  const project = await repository.getProject(scope);
  const universe = await repository.getUniverse({...scope, universeId});
  if (!project || !universe) return null;
  const [sources, universes, characters, members] = await Promise.all([
    repository.listProjectSources(scope), repository.listUniverses(scope),
    repository.listCharacters(scope), repository.listCharacterProfiles({...scope, universeId})
  ]);
  const ids = new Set(members.map(profile => profile.characterId));
  const present = characters.filter(character => ids.has(character.id));
  const resolved = await Promise.all(present.map(async character => {
    const profile = await repository.getResolvedCharacterProfile({...scope, universeId}, character.id);
    if (!profile) throw new Error("Workspace member has no resolved profile");
    return [character.id, profile] as const;
  }));
  return {project, sources, universes, universe, characters: present, profiles: Object.fromEntries(resolved)};
}
export function workspaceHref(projectId: string, universeId: string, view: CanvasView = "overview", characterId?: string): string {
  const params = new URLSearchParams({project: projectId, universe: universeId, view});
  if (view === "character" && characterId) params.set("character", characterId);
  return "/demo/agent?" + params.toString();
}
