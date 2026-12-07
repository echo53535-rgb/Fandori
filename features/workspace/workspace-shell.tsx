"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {useTranslations} from "next-intl";
import {ProjectSidebar} from "./project-sidebar";
import {WorkspaceCanvas} from "./workspace-canvas";
import {AgentPanel} from "./agent-panel";
import {workspaceHref,type WorkspaceSnapshot,type CanvasView} from "./workspace-data";

export function WorkspaceShell({snapshot,view,characterId}: {snapshot:WorkspaceSnapshot;view:CanvasView;characterId?:string}) {
  const t = useTranslations("Workspace");
  const router = useRouter();
  const [mobilePane,setMobilePane] = useState("canvas");
  return <div className={"agent-workspace mobile-"+mobilePane}><a href="#canvas" className="skip-link">{t("skip")}</a><div className="workspace-mobile-switch" role="group" aria-label={t("switchPanel")}>{["project","canvas","agent"].map(pane=><button key={pane} aria-pressed={mobilePane===pane} onClick={()=>setMobilePane(pane)}>{t("panel_"+pane)}</button>)}</div><ProjectSidebar onNavigate={()=>setMobilePane("canvas")} snapshot={snapshot} view={view} characterId={characterId}/><div className="canvas-column"><header className="agent-toolbar"><span>FANDORI <small>/ WORKSPACE</small></span><label><span>Universe</span><select aria-label={t("switchUniverse")} value={snapshot.universe.id} onChange={e=>router.push(workspaceHref(snapshot.project.id,e.target.value,view,characterId))}>{snapshot.universes.map(u=><option key={u.id} value={u.id}>{u.kind} · {u.name}</option>)}</select></label></header><WorkspaceCanvas snapshot={snapshot} view={view} characterId={characterId}/></div><AgentPanel snapshot={snapshot}/></div>;
}
