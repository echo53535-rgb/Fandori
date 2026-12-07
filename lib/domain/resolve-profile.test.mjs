import test from "node:test";
import assert from "node:assert/strict";
import {resolveProfile} from "./resolve-profile.ts";

const base = {id: "custom-base-1", projectId: "original-project", characterId: "custom-character", version: 1, fields: {identity: {text: "Archivist", source: "user"}, speech: {text: "Measured", source: "interpretation", reference: "creator-note"}}};
const profile = {id: "custom-profile", projectId: "original-project", universeId: "custom-world", characterId: "custom-character", baseVersionId: base.id, version: 1, overrides: {}, clearedFields: []};

test("resolves arbitrary characters and worlds without Demo data", () => {
  const result = resolveProfile(profile, [base]);
  assert.equal(result.identity.text, "Archivist");
  assert.equal(result.identity.inherited, true);
  assert.equal(result.speech.reference, "creator-note");
  assert.equal(result.background, undefined);
});
test("override preserves provenance and clear wins even with an override", () => {
  const p = {...profile, overrides: {speech: {text: "Direct", source: "user", reference: "AU note"}}, clearedFields: ["identity"]};
  const result = resolveProfile(p, [base]);
  assert.deepEqual(result.speech, {text: "Direct", source: "user", reference: "AU note", inherited: false});
  assert.equal(result.identity, undefined);
  assert.equal(resolveProfile({...p, clearedFields: ["speech"]}, [base]).speech, undefined);
});
test("resolver never mutates or returns mutable references to input entries", () => {
  const snapshot = JSON.stringify({profile, base});
  const result = resolveProfile(profile, [base]);
  result.speech.text = "changed outside";
  assert.equal(JSON.stringify({profile, base}), snapshot);
});
test("rejects missing, duplicate, wrong-character and cross-project base records", () => {
  assert.throws(() => resolveProfile(profile, []));
  assert.throws(() => resolveProfile(profile, [base, {...base}]));
  assert.throws(() => resolveProfile(profile, [{...base, characterId: "someone-else"}]));
  assert.throws(() => resolveProfile(profile, [{...base, projectId: "other-project"}]));
});
test("new base version is opt-in, not an automatic profile change", () => {
  const newer = {...base, id: "custom-base-2", version: 2, fields: {speech: {text: "New voice", source: "user"}}};
  assert.equal(resolveProfile(profile, [base, newer]).speech.text, "Measured");
  assert.equal(resolveProfile({...profile, baseVersionId: newer.id}, [base, newer]).speech.text, "New voice");
});
