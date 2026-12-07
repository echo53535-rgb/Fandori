import {useState} from "react";
import {useTranslations} from "next-intl";
import {ArrowUp, MessageSquare, Trash2} from "lucide-react";
import type {WorkspaceSnapshot} from "./workspace-data";

/** Composition only. No tools, generation, or formal writes in React.
 * Future run events and proposal actions enter through a server application API.
 */
export function AgentPanel({snapshot}: {snapshot: WorkspaceSnapshot}) {
  const t = useTranslations("Workspace");
  const [draft,setDraft] = useState("");
  return <aside className="agent-panel" aria-label={t("agentPanel")}><header className="agent-panel-header"><span><MessageSquare size={16} aria-hidden="true"/>Agent</span><small>{t("notConnected")}</small></header><div className="agent-context"><span>{t("taskContext")}</span><strong>{snapshot.project.name}</strong><p>{snapshot.universe.name}</p><small>{t("noStorySelected")}</small></div><div className="agent-conversation"><span className="agent-mark" aria-hidden="true">✳</span><h2>{t("agentIntroTitle")}</h2><p>{t("agentIntroText")}</p><div className="agent-status-note"><span>{t("taskStatus")}</span><strong>{t("notConnected")}</strong><p>{t("noExecution")}</p></div></div><div className="agent-composer"><label htmlFor="agent-draft">{t("taskDraft")}</label><textarea id="agent-draft" value={draft} onChange={e=>setDraft(e.target.value)} placeholder={t("taskPlaceholder")} maxLength={2000} rows={4}/><div className="composer-controls"><span>{draft.length} / 2000</span><div>{draft && <button type="button" onClick={()=>setDraft("")} aria-label={t("clearDraft")}><Trash2 size={15} aria-hidden="true"/></button>}<button type="button" disabled aria-label={t("sendUnavailable")} title={t("sendUnavailable")}><ArrowUp size={17} aria-hidden="true"/></button></div></div><p>{t("draftNotice")}</p></div><p className="agent-confirmation-note">{t("confirmationRule")}</p></aside>;
}
