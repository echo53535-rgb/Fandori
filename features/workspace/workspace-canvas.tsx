import Link from "next/link";
import {useTranslations} from "next-intl";
import {ArrowUpRight, BookOpen, GitBranch} from "lucide-react";
import {ProfileFields} from "./profile-fields";
import {workspaceHref, type WorkspaceSnapshot, type CanvasView} from "./workspace-data";

export function WorkspaceCanvas({snapshot, view, characterId}: {snapshot: WorkspaceSnapshot; view: CanvasView; characterId?: string}) {
  const t = useTranslations("Workspace");
  const {project, universe, universes, characters, profiles} = snapshot;
  const character = characters.find(c => c.id === characterId);
  const resolved = character ? profiles[character.id] : undefined;
  const title = view === "character" && character ? character.name : t("view_" + view);
  return <main id="canvas" className="agent-canvas"><div className="canvas-tab"><span>{universe.kind}</span><span>{title}</span><small>{t("readOnly")}</small></div><div className="canvas-content" aria-live="polite"><header className="canvas-heading"><p>{project.name} / {universe.name}</p><h1>{title}</h1></header>
    {view === "overview" && <><section className="workspace-intro"><span className="intro-index">01 / WORKSPACE</span><h2>{t("introTitle")}</h2><p>{t("introText")}</p><div className="workspace-stats"><span>{characters.length} {t("characters")}</span><span>{universes.length} Universes</span><span>{t("noAgent")}</span></div></section><section className="canvas-section"><h2>{t("currentWorld")}</h2><p>{universe.description}</p></section><div className="workspace-character-grid">{characters.map(c => <Link key={c.id} href={workspaceHref(project.id,universe.id,"character",c.id)}><span className="workspace-avatar">{c.name.slice(0,1)}</span><strong>{c.name}</strong><small>{profiles[c.id]?.fields.identity?.text}</small><ArrowUpRight size={15} aria-hidden="true" /></Link>)}</div></>}
    {view === "character" && (character && resolved ? <><div className="canvas-character-heading"><span className="workspace-avatar large">{character.name.slice(0,1)}</span><div><span>{character.romanized}</span><p>{t("profileVersion",{base:resolved.baseVersion.version,profile:resolved.profile.version})}</p></div></div><ProfileFields fields={resolved.fields} baseVersion={resolved.baseVersion.version}/><p className="canvas-footnote">{t("profileNotice")}</p></> : <section className="canvas-empty"><UsersPlaceholder/><h2>{t("selectCharacter")}</h2><p>{t("selectHint")}</p></section>)}
    {(view === "world" || view === "universes") && <><section className="world-note"><span>{universe.kind} / {t("currentWorld")}</span><h2>{universe.name}</h2><p>{universe.description}</p><dl><dt>{t("premise")}</dt><dd>{universe.premise}</dd><dt>{t("boundaries")}</dt><dd>{universe.exclusions}</dd></dl></section><p className="canvas-footnote">{t("worldNotice")}</p><section className="canvas-section"><h2>{t("source")}</h2>{snapshot.sources.map(s => <div key={s.id}><p>{s.name} · {s.author} · {s.version}</p>{s.reference && <a href={s.reference} target="_blank" rel="noreferrer">{t("sourceLink")} ↗</a>}</div>)}<p className="canvas-footnote">{t("spoilers")}</p></section></>}
    {(view === "relationships" || view === "stories") && <section className="canvas-empty">{view === "relationships" ? <GitBranch size={35} strokeWidth={1} aria-hidden="true"/> : <BookOpen size={35} strokeWidth={1} aria-hidden="true"/>}<h2>{t(view === "relationships" ? "relationshipsMissing" : "storiesMissing")}</h2><p>{t(view === "relationships" ? "relationshipsExplanation" : "storiesExplanation")}</p><Link href={workspaceHref(project.id,universe.id,"character",characters[0]?.id)}>{t("browseProfiles")}<ArrowUpRight size={14} aria-hidden="true"/></Link></section>}
    <footer className="canvas-legal">{t("legal")}</footer></div></main>;
}
function UsersPlaceholder() { return <span className="workspace-avatar large" aria-hidden="true">?</span>; }
