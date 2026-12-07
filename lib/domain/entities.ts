/** Storage-independent entities. IDs are not limited to the demonstration cast. */
export type ProjectId = string;
export type UniverseId = string;
export type CharacterId = string;
export type SourceKind = "canon" | "interpretation" | "user";
export const profileFields = [
  "identity",
  "background",
  "personality",
  "speech",
] as const;
export type ProfileField = (typeof profileFields)[number];
export type ProfileEntry = {
  text: string;
  source: SourceKind;
  reference?: string;
};
export type ProfileFields = Partial<Record<ProfileField, ProfileEntry>>;

export type Project = {
  id: ProjectId;
  name: string;
  type: "Fanfiction" | "Original Fiction";
};
export type ProjectSource = {
  id: string;
  projectId: ProjectId;
  name: string;
  author?: string;
  version?: string;
  reference?: string;
};
export type Universe = {
  id: UniverseId;
  projectId: ProjectId;
  name: string;
  kind: "Canon" | "AU" | "General";
  description: string;
  premise: string;
  exclusions: string;
};
export type Character = {
  id: CharacterId;
  projectId: ProjectId;
  name: string;
  romanized?: string;
};
export type BaseVersion = {
  id: string;
  projectId: ProjectId;
  characterId: CharacterId;
  version: number;
  fields: ProfileFields;
};
export type CharacterProfile = {
  id: string;
  projectId: ProjectId;
  characterId: CharacterId;
  universeId: UniverseId;
  baseVersionId: string;
  version: number;
  overrides: ProfileFields;
  clearedFields: ProfileField[];
};
export type EffectiveEntry = ProfileEntry & { inherited: boolean };
export type EffectiveProfile = Partial<Record<ProfileField, EffectiveEntry>>;

/** User-supplied reference material is never embedded in CharacterProfile. */
export type SourceStatus = "Uploaded" | "Processing" | "Ready" | "Failed";
export type OriginalSource = {
  statusHistory?: { status: SourceStatus; at: string }[];
  id: string;
  projectId: ProjectId;
  title: string;
  author: string;
  sourceType: string;
  language: string;
  description: string;
  status: SourceStatus;
  error?: string;
  confirmed: boolean;
  revision: number;
  createdAt: string;
};
export type SourceDocument = {
  id: string;
  sourceId: string;
  projectId: ProjectId;
  fileName: string;
  format: string;
  byteSize: number;
  contentBase64: string;
};
export type SourceSection = {
  id: string;
  sourceId: string;
  projectId: ProjectId;
  title: string;
  order: number;
  text: string;
  pageNumber?: number;
};
export type SourceChunk = {
  id: string;
  sourceId: string;
  sectionId: string;
  projectId: ProjectId;
  text: string;
  startOffset: number;
  endOffset: number;
};
export type SourceReference = {
  id: string;
  sourceId: string;
  projectId: ProjectId;
  sectionId: string;
  chunkId: string;
  sourceTitle: string;
  sectionTitle: string;
  pageNumber?: number;
  relevantContext: string;
};
export type Relationship = {
  id: string;
  projectId: ProjectId;
  universeId: UniverseId;
  sourceCharacterId: CharacterId;
  targetCharacterId: CharacterId;
  type: string;
  direction: "directed" | "mutual";
  description: string;
  version: number;
};
export type NodePosition = { characterId: CharacterId; x: number; y: number };
export type UniverseSource = {
  universeId: UniverseId;
  sourceId: string;
  projectId: ProjectId;
};
