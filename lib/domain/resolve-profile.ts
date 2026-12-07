import {profileFields} from "./entities.ts";
import type {BaseVersion, CharacterProfile, EffectiveProfile} from "./entities.ts";

/** Pure resolver: callers must supply the base records, never a global Demo default.
 * A clear takes precedence over an override. Missing fields remain absent.
 */
export function resolveProfile(profile: CharacterProfile, bases: readonly BaseVersion[]): EffectiveProfile {
  const matches = bases.filter(base => base.id === profile.baseVersionId);
  const base = matches[0];
  if (matches.length !== 1 || !base || base.characterId !== profile.characterId || base.projectId !== profile.projectId) {
    throw new Error("Profile references an invalid base version");
  }
  const result: EffectiveProfile = {};
  for (const field of profileFields) {
    if (profile.clearedFields.includes(field)) continue;
    const override = profile.overrides[field];
    const entry = override ?? base.fields[field];
    if (entry) result[field] = {...entry, inherited: !override};
  }
  return result;
}
