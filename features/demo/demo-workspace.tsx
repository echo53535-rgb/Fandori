"use client";

import Link from "next/link";
import {ProfileFields} from "@/features/workspace/profile-fields";
import {useRouter, useSearchParams} from "next/navigation";
import {useTranslations} from "next-intl";
import {useState} from "react";
import {ArrowLeft, ArrowUpRight, BookOpen, ChevronRight, Layers, LayoutGrid, Search, Users} from "lucide-react";
import {demoProject, demoUniverses, demoCharacters, getDemoProfile, resolveProfile, isUniverseId, type CharacterId, type UniverseId} from "./demo-data";

export function DemoWorkspace() {
  const t = useTranslations("Demo");
  const params = useSearchParams();
  const router = useRouter();
  const rawUniverse = params.get("universe");
  const universeId: UniverseId = isUniverseId(rawUniverse) ? rawUniverse : "canon";
  const universe = demoUniverses.find(u => u.id === universeId)!;
  const rawView = params.get("view");
  const view = rawView === "characters" || rawView === "universes" ? rawView : "overview";
  const selected = demoCharacters.find(c => c.id === params.get("character"));
  const [query, setQuery] = useState("");
  const characters = demoCharacters.filter(c => (c.name + c.romanized).toLowerCase().includes(query.trim().toLowerCase()));
  function navigate(next: {universe?: UniverseId; view?: string; character?: CharacterId | null}) {
    const search = new URLSearchParams();
    search.set("universe", next.universe ?? universeId);
    search.set("view", next.view ?? view);
    const character = next.character === undefined ? selected?.id : next.character;
    if (character && (next.view ?? view) === "characters") search.set("character", character);
    router.push("/demo/workspace?" + search.toString(), {scroll: false});
  }
  const nav = [{id: "overview", label: "overview", icon: LayoutGrid}, {id: "characters", label: "characters", icon: Users}, {id: "universes", label: "universes", icon: Layers}] as const;
  const profile = selected ? getDemoProfile(universeId, selected.id) : null;
  const effective = profile ? resolveProfile(profile) : null;
  return (
    <div className="demo-workspace">
      <a href="#workspace-main" className="skip-link">{t("skip")}</a>
      <aside className="workspace-sidebar"><Link href="/" className="workspace-brand">✳ fandori.</Link><Link href="/demo" className="demo-back"><ArrowLeft size={14} aria-hidden="true" />{t("allProjects")}</Link><div className="sidebar-project"><span className="demo-eyebrow">FANFICTION</span><strong>{demoProject.name}</strong><span>{t("demoProject")}</span></div><nav aria-label={t("workspaceNav")}>{nav.map(({id,label,icon:Icon})=><button key={id} type="button" className={view===id?"workspace-nav active":"workspace-nav"} aria-current={view===id?"page":undefined} onClick={()=>navigate({view:id,character:null})}><Icon size={17} aria-hidden="true" />{t(label)}<ChevronRight size={14} aria-hidden="true" /></button>)}</nav><div className="sidebar-pending"><span>{t("nextModules")}</span><p>{t("nextModulesList")}</p></div><p className="sidebar-mode">DEMO / {t("noLiveAI")}</p></aside>
      <div className="workspace-body"><header className="workspace-topbar"><span className="workspace-breadcrumb">{demoProject.name}<ChevronRight size={13} aria-hidden="true" />{t(view)}</span><label className="universe-select"><span>Universe</span><select value={universeId} onChange={e=>navigate({universe:e.target.value as UniverseId})} aria-label={t("switchUniverse")}>{demoUniverses.map(u=><option key={u.id} value={u.id}>{u.kind} · {u.name}</option>)}</select></label></header><div className="demo-banner"><span>DEMO</span><p>{t("readOnlyNotice")}</p></div>
      <main id="workspace-main" className="workspace-main"><div className="workspace-page-heading"><div><p className="demo-eyebrow">{universe.kind} / {t("currentUniverse")}</p><h1>{view==="overview"?universe.name:t(view)}</h1><p>{view==="overview"?universe.description:view==="characters"?t("characterIntro"):t("universeIntro")}</p></div><span className="universe-pill">{universe.kind}</span></div>
      {view==="overview" && <><section className={"universe-brief " + universe.tone}><div><span className="demo-eyebrow">WORLD PREMISE</span><h2>{t("premise")}</h2><p>{universe.premise}</p></div><div><span className="demo-eyebrow">CONTEXT BOUNDARY</span><h2>{t("excluded")}</h2><p>{universe.exclusions}</p></div></section><section className="overview-section"><div className="section-heading"><h2>{t("currentCharacters")}</h2><button onClick={()=>navigate({view:"characters",character:null})}>{t("viewAll")}<ArrowUpRight size={15} aria-hidden="true" /></button></div><div className="overview-characters">{demoCharacters.map(c=><button key={c.id} className="overview-character" onClick={()=>navigate({view:"characters",character:c.id})}><span className={"demo-avatar " + c.color}>{c.initial}</span><strong>{c.name}</strong><span>{resolveProfile(getDemoProfile(universeId,c.id)).identity?.text}</span></button>)}</div></section><section className="source-block"><BookOpen size={19} aria-hidden="true" /><div><h2>{t("sourceTitle")}</h2><p>{demoProject.source} · {demoProject.version} · {demoProject.author}</p><a href={demoProject.reference} target="_blank" rel="noreferrer">{t("officialSource")}<ArrowUpRight size={13} aria-hidden="true" /></a><p className="source-warning">{t("sourceWarning")}</p></div></section></>}
      {view==="characters" && <div className="character-browser"><section className="character-list-panel" aria-label={t("characters")}><label className="character-search"><Search size={16} aria-hidden="true" /><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} /></label><p className="list-count">{t("characterCount",{count:characters.length})}</p>{characters.length===0?<p className="search-empty">{t("noResults")}</p>:characters.map(c=><button key={c.id} className={"character-list-item"+(selected?.id===c.id?" selected":"")} aria-pressed={selected?.id===c.id} onClick={()=>navigate({character:c.id})}><span className={"demo-avatar " + c.color}>{c.initial}</span><span><strong>{c.name}</strong><small>{c.romanized}</small></span><ChevronRight size={15} aria-hidden="true" /></button>)}</section><section className="profile-panel" aria-label={t("profileDetail")}>{selected && effective && profile?<><div className="profile-heading"><span className={"demo-avatar large " + selected.color}>{selected.initial}</span><div><span className="demo-eyebrow">{universe.kind} PROFILE</span><h2>{selected.name}</h2><p>{selected.romanized}</p></div></div><p className="profile-context">{universe.name} · {t("baseVersion")} v1</p><ProfileFields fields={effective} baseVersion={1}/><p className="profile-footnote">{t("profileBoundary")}</p></>:<div className="profile-empty"><Users size={34} strokeWidth={1} aria-hidden="true" /><h2>{t("selectCharacter")}</h2><p>{t("selectCharacterHint")}</p></div>}</section></div>}
      {view==="universes" && <><div className="universe-list">{demoUniverses.map(u=><article key={u.id} className={"universe-option " + u.tone}><div className="section-heading"><span className="demo-eyebrow">{u.kind}</span>{u.id===universeId&&<span className="current-indicator">{t("current")}</span>}</div><h2>{u.name}</h2><p>{u.description}</p><dl><dt>{t("premise")}</dt><dd>{u.premise}</dd><dt>{t("excluded")}</dt><dd>{u.exclusions}</dd></dl><button className="universe-open" disabled={u.id===universeId} onClick={()=>navigate({universe:u.id,view:"overview",character:null})}>{u.id===universeId?t("currentlyOpen"):t("openUniverse")}<ArrowUpRight size={16} aria-hidden="true" /></button></article>)}</div><aside className="profile-footnote">{t("isolationNotice")}</aside></>}
      <footer className="workspace-footer">{t("legal")}</footer></main></div>
    </div>
  );
}
