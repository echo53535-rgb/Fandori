import {useTranslations} from "next-intl";
import {profileFields} from "@/lib/domain/entities";
import type {EffectiveProfile} from "@/lib/domain/entities";

/** Shared display for the old Demo and the independent Workspace. */
export function ProfileFields({fields, baseVersion}: {fields: EffectiveProfile; baseVersion: number}) {
  const t = useTranslations("Demo");
  return <div className="profile-fields">{profileFields.map(field => {
    const entry = fields[field];
    return entry ? <article key={field} className="profile-field"><div><h3>{t(field)}</h3><span className={"source-badge " + entry.source}>{t("source_" + entry.source)}</span></div><p>{entry.text}</p><small>{entry.inherited ? t("inheritedVersion", {version: baseVersion}) : t("universeSpecific")}{entry.reference && <> · <a href={entry.reference} target="_blank" rel="noreferrer">{t("reference")}</a></>}</small></article> : null;
  })}</div>;
}
