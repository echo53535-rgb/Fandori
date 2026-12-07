import type {Project, Universe, Character, BaseVersion, CharacterProfile, ProfileEntry} from "../../lib/domain/entities.ts";
import {resolveProfile as resolveDomainProfile} from "../../lib/domain/resolve-profile.ts";
export type {SourceKind, ProfileField, ProfileEntry, BaseVersion, EffectiveEntry} from "../../lib/domain/entities.ts";

// These closed IDs and display colors belong to this seed, not the domain.
export type UniverseId = "canon" | "survey-au";
export type CharacterId = "eren" | "mikasa" | "armin" | "jean";
export type DemoCharacter = Character & {id: CharacterId; romanized: string; initial: string; color: string};
export type DemoProfile = CharacterProfile & {characterId: CharacterId; universeId: UniverseId};
type DemoUniverse = Universe & {id: UniverseId; tone: string};

const official = "https://shingeki.tv/season1/character/";
const fact = (text: string): ProfileEntry => ({text, source: "canon", reference: official});
const reading = (text: string): ProfileEntry => ({text, source: "interpretation"});
const user = (text: string): ProfileEntry => ({text, source: "user"});

export const demoProject: Project & {source: string; author: string; version: string; reference: string} = {id: "aot-demo", name: "进击的巨人", type: "Fanfiction", source: "進撃の巨人 / Attack on Titan", author: "諫山創", version: "TV Anime · 第一季（2013）", reference: official};
export const demoUniverses = [
  {id: "canon", projectId: demoProject.id, name: "104 期毕业时点", kind: "Canon", description: "第 104 期训练兵毕业后、托洛斯特区攻防战之前。只使用该时点的资料，不提前引用后续身份或经历。", premise: "保留原作的巨人、城墙与训练兵体系。人物关系按此时点记录。", exclusions: "不包含第一季后续剧情及后期身份揭示。", tone: "lavender"},
  {id: "survey-au", projectId: demoProject.id, name: "无巨人的墙外测绘", kind: "AU", description: "四名成年角色组成民间测绘团队，调查许可范围之外的旧观测站。身份、成长经历和关系基础均为用户创作。", premise: "世界不存在巨人。城墙用于防灾与边境管理；队伍受许可和安全规则约束，不存在军队指挥关系。", exclusions: "不继承艾伦的丧母经历、三笠被艾伦救助的经历，以及第 104 期训练兵身份。", tone: "mint"}
] as const satisfies readonly DemoUniverse[];
export const demoCharacters: DemoCharacter[] = [
  {id: "eren", projectId: demoProject.id, name: "艾伦·耶格尔", romanized: "Eren Yeager", initial: "E", color: "peach"},
  {id: "mikasa", projectId: demoProject.id, name: "三笠·阿克曼", romanized: "Mikasa Ackerman", initial: "M", color: "rose"},
  {id: "armin", projectId: demoProject.id, name: "阿尔敏·阿诺德", romanized: "Armin Arlert", initial: "A", color: "mint"},
  {id: "jean", projectId: demoProject.id, name: "让·基尔希斯坦", romanized: "Jean Kirstein", initial: "J", color: "lavender"}
];
export const demoBaseVersions: BaseVersion[] = demoCharacters.map(c => ({
  id: c.id + "-base-v1", projectId: demoProject.id, characterId: c.id, version: 1, fields: {speech: reading({
    eren: "表达立场直接，情绪激动时容易争辩。不是固定口头禅，也不代表任何时期都如此。",
    mikasa: "表达通常简洁，更关注具体行动。克制不等于没有情绪，也不等于总是服从艾伦。",
    armin: "倾向解释条件、可能性和后果。分析能力不代表判断永远正确。",
    jean: "习惯直接指出问题；争执时可能带有讽刺，但不应只承担嘲讽角色。"
  }[c.id])}
}));
export const demoProfiles: DemoProfile[] = [
  {id: "canon-eren-profile", projectId: demoProject.id, version: 1, characterId: "eren", universeId: "canon", baseVersionId: "eren-base-v1", clearedFields: [], overrides: {identity: fact("第 104 期训练兵，以第五名成绩毕业，希望加入调查兵团。"), background: fact("玛利亚之墙遭袭时失去母亲。向往墙外世界。"), personality: reading("目标意识强，行动冲劲足；受阻时可能把谨慎理解为退缩。后一项是行为解读，不是原作固定定义。")}},
  {id: "canon-mikasa-profile", projectId: demoProject.id, version: 1, characterId: "mikasa", universeId: "canon", baseVersionId: "mikasa-base-v1", clearedFields: [], overrides: {identity: fact("第 104 期训练兵，以首席成绩毕业。"), background: fact("幼年曾被艾伦救下，此后与他共同生活。重视保护艾伦。"), personality: reading("重视重要关系，面对危险时倾向迅速行动。不默认将她与艾伦标为恋人。")}},
  {id: "canon-armin-profile", projectId: demoProject.id, version: 1, characterId: "armin", universeId: "canon", baseVersionId: "armin-base-v1", clearedFields: [], overrides: {identity: fact("第 104 期训练兵，知识与课堂表现具有优势。"), background: fact("艾伦与三笠的童年伙伴，曾向艾伦介绍墙外世界。"), personality: reading("对自己的体能和胆量缺乏信心，但倾向通过分析寻找可行路径。")}},
  {id: "canon-jean-profile", projectId: demoProject.id, version: 1, characterId: "jean", universeId: "canon", baseVersionId: "jean-base-v1", clearedFields: [], overrides: {identity: fact("第 104 期训练兵，以第六名成绩毕业，擅长理解和运用立体机动装置。"), background: fact("训练时期与艾伦经常争执，表达直率。"), personality: reading("相比艾伦更关注现实条件和个人风险。分歧不等于两人是仇敌。")}},
  {id: "survey-au-eren-profile", projectId: demoProject.id, version: 1, characterId: "eren", universeId: "survey-au", baseVersionId: "eren-base-v1", clearedFields: [], overrides: {identity: user("成年民间外业测绘员。"), background: user("母亲仍在世。从小不满墙外活动限制，想亲自核实被禁止接近的地区；没有原作的丧母复仇动机。"), personality: user("急于获得现场证据，容易低估程序对团队的意义。")}},
  {id: "survey-au-mikasa-profile", projectId: demoProject.id, version: 1, characterId: "mikasa", universeId: "survey-au", baseVersionId: "mikasa-base-v1", clearedFields: [], overrides: {identity: user("成年绳索与现场安全员，对全队负责。"), background: user("父母仍在世。在专业培训中认识其他成员，没有被艾伦救下或与他共同生活的经历。"), personality: user("坚持撤离方案与全员确认，不是艾伦的私人保护者。"), speech: user("用明确的安全条件说明立场，不把对艾伦的情感当作决策依据。")}},
  {id: "survey-au-armin-profile", projectId: demoProject.id, version: 1, characterId: "armin", universeId: "survey-au", baseVersionId: "armin-base-v1", clearedFields: [], overrides: {identity: user("成年地图与档案分析员。"), background: user("与艾伦保留童年朋友关系。希望旧地图中的疑点能获得现场验证，与三笠是培训后认识的同事。"), personality: user("善于解释不确定性，但担心分析永远停留在纸面。不会替团队宣布所有问题已解决。")}},
  {id: "survey-au-jean-profile", projectId: demoProject.id, version: 1, characterId: "jean", universeId: "survey-au", baseVersionId: "jean-base-v1", clearedFields: [], overrides: {identity: user("成年后勤与项目联络员。"), background: user("通过项目认识艾伦，重视许可、撤离和团队责任，没有军事指挥权。"), personality: user("关心专业信誉与执行条件，反对无准备行动，不等于单纯胆小。")}}
];
/** Compatibility helper for existing Demo UI/tests. All resolution rules live in
 * the generic domain resolver; only this seed helper supplies Demo defaults.
 */
export function resolveProfile(profile: DemoProfile, bases: readonly BaseVersion[] = demoBaseVersions) {
  return resolveDomainProfile(profile, bases);
}
export function getDemoProfile(universeId: UniverseId, characterId: CharacterId): DemoProfile {
  const profile = demoProfiles.find(p => p.universeId === universeId && p.characterId === characterId);
  if (!profile) throw new Error("Character is not a member of this Universe");
  return profile;
}
export function isUniverseId(value: string | null): value is UniverseId { return value === "canon" || value === "survey-au"; }
