"use client";
import Link from "next/link";
import { AgentConversation, type AgentSnapshot } from "./agent-conversation";
import { StoryMaterials } from "./story-materials";
import { AgentCanvas } from "./agent-canvas";
import type { CanvasArtifact } from "@/lib/agent/contracts";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  BookOpen,
  Users,
  GitBranch,
  Layers,
  Folder,
  PanelRight,
} from "lucide-react";
import { api, action, type ProductSnapshot } from "./api-client";
import { Modal } from "./modal";
import { SourceLibrary } from "./source-library";
import { RelationshipMap } from "./relationship-map";
import { ProfileFields } from "@/features/workspace/profile-fields";
import type {
  Character,
  Relationship,
  NodePosition,
} from "@/lib/domain/entities";
const views = [
  "materials",
  "sources",
  "characters",
  "relationships",
  "world",
  "stories",
] as const;
type View = (typeof views)[number];
export function ProductWorkspace() {
  const router = useRouter(),
    params = useSearchParams();
  const projectId = params.get("project") ?? "",
    universeId = params.get("universe") ?? "";
  const raw = params.get("view") ?? "stories";
  const view: View = views.includes(raw as View) ? (raw as View) : "stories";
  const [state, setState] = useState<ProductSnapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [dialog, setDialog] = useState<string | null>(null),
    [selected, setSelected] = useState(""),
    [relationship, setRelationship] = useState<Relationship | null>(null),
    [endpoints, setEndpoints] = useState<[string, string] | null>(null),
    [agentResult, setAgentResult] = useState<{
      artifact: CanvasArtifact;
      agent: AgentSnapshot;
    } | null>(null),
    [pane, setPane] = useState("canvas"),
    [agentOpen, setAgentOpen] = useState(true),
    [reference, setReference] = useState(""),
    [writerDirty, setWriterDirty] = useState(false),
    [askDraft, setAskDraft] = useState<{id:number;text:string}|null>(null);
  const markDirty = useCallback((dirty:boolean)=>setWriterDirty(dirty),[]);
  const askAI = useCallback((text:string)=>{setAskDraft({id:Date.now(),text});setAgentOpen(true);setPane("conversation")},[]);
  const requestVersion = useRef(0);
  const report = useCallback((message: string) => setError(message), []);
  const url = useCallback(
    () =>
      "/api/workspace?" +
      new URLSearchParams({ project: projectId, universe: universeId }),
    [projectId, universeId],
  );
  const refresh = useCallback(async () => {
    const g = ++requestVersion.current;
    const data = await api<ProductSnapshot>(url());
    if (g === requestVersion.current) setState(data);
  }, [url]);
  useEffect(() => {
    let cancelled = false;
    const g = ++requestVersion.current;
    api<ProductSnapshot>(url())
      .then((s) => {
        if (!cancelled && g === requestVersion.current) {
          setState(s);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled && g === requestVersion.current) {
          setState(null);
          setError(e.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url]);
  function navigate(project: string, universe: string, next: View = view) {
    if ((project !== projectId || universe !== universeId) && writerDirty) { setError("还有未保存的章节草稿。请返回写作区保存后，再切换项目或 AU。"); setPane("canvas"); return; }
    if(project !== projectId || universe !== universeId){setAskDraft(null);setReference("");}
    const search = new URLSearchParams();
    if (project) search.set("project", project);
    if (universe) search.set("universe", universe);
    search.set("view", next);
    if (
      project === projectId &&
      universe === universeId &&
      params.get("conversation")
    )
      search.set("conversation", params.get("conversation")!);
    router.push("/workspace?" + search);
    setSelected("");
    setDialog(null);
    setAgentResult(null);
    setPane("canvas");
  }
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const valid =
    state?.project?.id === projectId &&
    (state?.universe?.id ?? "") === universeId;
  const current = valid ? state : null;
  const members =
    current?.characters
      .filter((c) => current.profiles[c.id])
      .map((c) => ({
        ...c,
        name: current.profiles[c.id].fields.identity?.text || c.name,
      })) ?? [];
  const chosen = current?.characters.find((c) => c.id === selected);
  const profile = chosen ? current?.profiles[chosen.id] : undefined;
  function openProfile(id: string) {
    setSelected(id);
    setDialog("profile");
  }
  const createProject = () => setDialog("project");
  const dataFrom = (form: HTMLFormElement) =>
    Object.fromEntries(new FormData(form));
  const p = current?.project,
    u = current?.universe;
  const agentScope = useMemo(
    () => (projectId && universeId && valid ? { projectId, universeId } : null),
    [projectId, universeId, valid],
  );
  const artifactScope = agentResult?.agent.runs.find(
    (run) => run.id === agentResult.artifact.runId,
  )?.scope;
  return (
    <div className={"product-workspace pane-" + pane + (agentOpen ? "" : " agent-collapsed")}>
      <a className="skip-link" href="#product-writing">
        跳转到写作区
      </a>
      <div className="product-mobile">
        <button
          onClick={() => setPane("materials")}
          aria-pressed={pane === "materials"}
        >
          资料
        </button>
        <button
          onClick={() => setPane("conversation")}
          aria-pressed={pane === "conversation"}
        >
          对话
        </button>
        <button
          onClick={() => setPane("canvas")}
          aria-pressed={pane === "canvas"}
        >
          写作与资料
        </button>
      </div>
      <aside className="product-sidebar">
        <Link href="/" className="product-brand">
          ✳ fandori.
        </Link>
        <div className="sidebar-heading">
          <span>
            <Folder size={14} />
            Projects
          </span>
          <button onClick={createProject} aria-label="创建项目">
            <Plus size={16} />
          </button>
        </div>
        <label className="product-select">
          <span>当前项目</span>
          <select
            aria-label="切换项目"
            value={projectId}
            onChange={(e) => navigate(e.target.value, "", "stories")}
          >
            <option value="">选择项目</option>
            {state?.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {state?.projects.length === 0 && (
          <p className="sidebar-empty">还没有项目。先创建你的创作空间。</p>
        )}
        {p && (
          <>
            <div className="sidebar-heading">
              <span>
                <Layers size={14} />
                Universes
              </span>
              <button
                onClick={() => setDialog("universe")}
                aria-label="创建 Universe"
              >
                <Plus size={16} />
              </button>
            </div>
            <select
              aria-label="切换 Universe"
              value={universeId}
              onChange={(e) => navigate(projectId, e.target.value)}
            >
              <option value="">选择 Universe</option>
              {current?.universes.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.kind} · {u.name}
                </option>
              ))}
            </select>
            {current?.universes.length === 0 && (
              <p className="sidebar-empty">
                没有默认 Canon 或 AU，请创建自己的 Universe。
              </p>
            )}
            <nav aria-label="项目资料">
              <button
                aria-current={view === "materials" ? "page" : undefined}
                onClick={() => navigate(projectId, universeId, "materials")}
              >
                <Folder size={15} />
                项目资料
              </button>
              <button
                aria-current={view === "sources" ? "page" : undefined}
                onClick={() => navigate(projectId, universeId, "sources")}
              >
                <BookOpen size={15} />
                原著参考 <small>{current?.sources.length}</small>
              </button>
              <button
                aria-current={view === "characters" ? "page" : undefined}
                onClick={() => navigate(projectId, universeId, "characters")}
              >
                <Users size={15} />
                角色档案
              </button>
              {members.map((c) => (
                <button
                  className="sidebar-character"
                  key={c.id}
                  onClick={() => {
                    navigate(projectId, universeId, "characters");
                    setSelected(c.id);
                  }}
                >
                  {c.name}
                </button>
              ))}
              <button
                aria-current={view === "relationships" ? "page" : undefined}
                onClick={() => navigate(projectId, universeId, "relationships")}
              >
                <GitBranch size={15} />
                人物关系
              </button>
              <button
                aria-current={view === "world" ? "page" : undefined}
                onClick={() => navigate(projectId, universeId, "world")}
              >
                <Layers size={15} />
                世界设定
              </button>
              <button
                aria-current={view === "stories" ? "page" : undefined}
                onClick={() => navigate(projectId, universeId, "stories")}
              >
                <BookOpen size={15} />
                写作 / 章节
              </button>
            </nav>
          </>
        )}
        <footer>
          <span>本地私有资料</span>
          <p>服务端保存；通过当前浏览器会话访问。尚无账号或跨设备同步。</p>

        </footer>
      </aside>
      <aside
        className="product-canvas"
        id="product-writing"
        aria-label="写作与项目资料"
      >
        <header>
          <span>
            <PanelRight size={16} />
            写作与资料
          </span>
          <div className="workspace-header-actions"><small>{busy ? "保存处理中" : "用户资料"}</small><button onClick={()=>{setAgentOpen(v=>!v);setPane("conversation")}}>{agentOpen?"收起 AI":"打开 AI"}</button><button onClick={()=>setDialog("settings")}>设置</button></div>
        </header>
        <div className="product-canvas-content">
          {error && (
            <p role="alert" className="product-error">
              {error}
            </p>
          )}
          {agentResult &&
          artifactScope?.projectId === projectId &&
          artifactScope?.universeId === universeId &&
          current?.project &&
          current?.universe ? (
            <AgentCanvas
              key={agentResult.artifact.id}
              artifact={agentResult.artifact}
              agent={agentResult.agent}
              snapshot={current}
              onSaved={refresh}
              onClose={() => setAgentResult(null)}
            />
          ) : null}
          {!projectId ? (
            <div className="product-empty">
              <h2>创建你的第一个项目</h2>
              <p>
                添加角色、AU 和故事章节，开始整理你的创作资料。
              </p>
              <button onClick={createProject}>创建项目</button>
            </div>
          ) : !current ? (
            error ? (
              <div className="product-empty">
                <h3>无法读取当前项目。</h3>
                <p>{error}</p>
                <button onClick={() => navigate("", "", "materials")}>
                  选择其他项目
                </button>
              </div>
            ) : (
              <p>正在读取当前资料…</p>
            )
          ) : (
            <>
              <div className="product-context-heading">
                <span>
                  {p?.name} {u && " / " + u.name}
                </span>
                <h2>
                  {
                    {
                      materials: "Project Materials",
                      sources: "Original Source Library",
                      characters: "Character Hub",
                      relationships: "Relationship Map",
                      world: "World Building",
                      stories: "写作 / 章节",
                    }[view]
                  }
                </h2>
              </div>
              {view === "sources" && (
                <SourceLibrary
                  key={projectId}
                  projectId={projectId}
                  sources={current.sources}
                  universeId={u?.id}
                  linkedIds={current.sourceIds}
                  onChanged={refresh}
                  onError={report}
                />
              )}
              {view === "materials" && (
                <>
                  <p className="product-notice">
                    项目资料由你创建。没有默认角色、Universe
                    或故事。原著文件只作为参考，不自动复制到正式档案。
                  </p>
                  <div className="material-cards">
                    <button onClick={() => setDialog("universe")}>
                      <Layers size={21} />
                      <strong>{current.universes.length} Universes</strong>
                      <span>创建世界并独立管理设定</span>
                    </button>
                    <button
                      onClick={() => navigate(projectId, universeId, "sources")}
                    >
                      <BookOpen size={21} />
                      <strong>{current.sources.length} Original Sources</strong>
                      <span>上传或粘贴原著参考</span>
                    </button>
                    <button
                      onClick={() =>
                        navigate(projectId, universeId, "characters")
                      }
                    >
                      <Users size={21} />
                      <strong>{members.length} Characters</strong>
                      <span>查看当前 Universe 角色</span>
                    </button>
                  </div>
                  {u && (
                    <section className="product-world">
                      <h3>
                        {u.name} · {u.kind}
                      </h3>
                      <p>{u.premise || "尚未填写世界前提。"}</p>
                      <p>{u.exclusions || "尚未填写资料边界。"}</p>
                      <p className="product-muted">
                        当前关联 {current.sourceIds.length}{" "}
                        部原著资料；不自动继承全文。
                      </p>
                    </section>
                  )}
                </>
              )}
              {view === "characters" && (
                <>
                  <div className="product-section-heading">
                    <p>角色背景与说话方式仅保存在当前 Universe。</p>
                    <button
                      className="product-primary"
                      disabled={!u}
                      onClick={() => setDialog("character")}
                    >
                      添加角色
                    </button>
                  </div>
                  {!u ? (
                    <UniverseEmpty onCreate={() => setDialog("universe")} />
                  ) : (
                    <>
                      <div className="character-grid">
                        {members.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => setSelected(c.id)}
                            className={selected === c.id ? "selected" : ""}
                          >
                            <span className="map-avatar">
                              {c.name.slice(0, 1)}
                            </span>
                            <strong>
                              {current.profiles[c.id]?.fields.identity?.text ||
                                c.name}
                            </strong>
                          </button>
                        ))}
                      </div>
                      {members.length === 0 && (
                        <p className="product-empty">
                          当前 Universe 没有角色，可以新建或从项目角色库加入。
                        </p>
                      )}
                      {current.characters
                        .filter((c) => !current.profiles[c.id])
                        .map((c) => (
                          <button
                            className="join-character"
                            disabled={busy}
                            key={c.id}
                            onClick={() =>
                              run(() =>
                                action("joinCharacter", {
                                  projectId,
                                  universeId,
                                  characterId: c.id,
                                }),
                              )
                            }
                          >
                            将「{c.name}」加入当前 Universe
                          </button>
                        ))}
                      {chosen && profile && (
                        <section className="product-profile">
                          <div className="product-section-heading">
                            <h3>
                              {profile.fields.identity?.text || chosen.name}
                            </h3>
                            <button onClick={() => setDialog("profile")}>
                              编辑当前 Profile
                            </button>
                          </div>
                          <ProfileFields
                            fields={profile.fields}
                            baseVersion={profile.baseVersion.version}
                          />
                        </section>
                      )}
                    </>
                  )}
                </>
              )}
              {view === "relationships" && (
                <>
                  <div className="product-section-heading">
                    <p>拖动节点保存位置。点击角色或连线查看并编辑。</p>
                    <button
                      className="product-primary"
                      disabled={!u || members.length < 2}
                      onClick={() => {
                        setRelationship(null);
                        setEndpoints(null);
                        setDialog("relationship");
                      }}
                    >
                      创建关系
                    </button>
                  </div>
                  {!u ? (
                    <UniverseEmpty onCreate={() => setDialog("universe")} />
                  ) : (
                    <>
                      <RelationshipMap
                        key={u.id + ":" + members.map((c) => c.id).join()}
                        characters={members}
                        relationships={current.relationships}
                        positions={current.positions}
                        onCharacter={openProfile}
                        onRelationship={(id) => {
                          setRelationship(
                            current.relationships.find((r) => r.id === id) ??
                              null,
                          );
                          setDialog("relationship");
                        }}
                        onConnect={(a, b) => {
                          setRelationship(null);
                          setEndpoints([a, b]);
                          setDialog("relationship");
                        }}
                        onPositions={(positions: NodePosition[]) =>
                          run(() =>
                            action("savePositions", {
                              projectId,
                              universeId,
                              positions,
                            }),
                          )
                        }
                      />
                      <p className="product-muted">
                        {current.relationships.length} 条关系 ·
                        箭头表示方向，双箭头表示双向关系。
                      </p>
                      <div className="relationship-list">
                        {current.relationships.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => {
                              setRelationship(r);
                              setDialog("relationship");
                            }}
                          >
                            {
                              members.find((c) => c.id === r.sourceCharacterId)
                                ?.name
                            }{" "}
                            {r.direction === "mutual" ? "↔" : "→"}{" "}
                            {
                              members.find((c) => c.id === r.targetCharacterId)
                                ?.name
                            }{" "}
                            · {r.type}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
              {view === "world" &&
                (u ? (
                  <section className="product-world">
                    <div className="product-section-heading"><h3>{u.name}</h3><button onClick={()=>setDialog("world")}>编辑世界设定</button></div>
                    <h4>世界前提</h4>
                    <p>{u.premise || "未填写"}</p>
                    <h4>不适用的资料</h4>
                    <p>{u.exclusions || "未填写"}</p>
                    <p className="product-muted">
                      记录地点、规则和背景，写作时随时查阅。目前保存为当前 AU 的世界前提。
                    </p>
                  </section>
                ) : (
                  <UniverseEmpty onCreate={() => setDialog("universe")} />
                ))}

            </>
          )}
          {current?.universe && <div hidden={view !== "stories"} className={reference ? "writing-with-reference" : ""}>
            <StoryMaterials key={projectId + ":" + universeId} projectId={projectId} universeId={universeId} revision={current.revision} onAsk={askAI} onDirty={markDirty}/>
            {view === "stories" && <div className="writing-reference-controls"><button onClick={()=>setReference(reference ? "" : "relationships")}>{reference?"关闭参考":"边写边看资料"}</button></div>}
            {view === "stories" && reference && <aside className="writing-reference" aria-label="写作参考"><div className="writing-tabs"><button onClick={()=>setReference("relationships")}>关系图</button><button onClick={()=>setReference("characters")}>角色</button></div>
              {reference === "relationships" ? members.length ? <RelationshipMap compact key={projectId + ":" + universeId + members.map(c=>c.id).join(",")} characters={members} relationships={current.relationships} positions={current.positions} onCharacter={openProfile} onRelationship={id=>{setRelationship(current.relationships.find(r=>r.id===id)??null);setDialog("relationship")}} onConnect={(a,b)=>{setRelationship(null);setEndpoints([a,b]);setDialog("relationship")}} onPositions={positions=>run(()=>action("savePositions",{projectId,universeId,positions}))}/> : <p>添加角色和关系后，可在这里查看关系图。</p> : <div>{members.map(c=><button key={c.id} onClick={()=>setSelected(c.id)}>{c.name}</button>)}{chosen&&profile&&<><h3>{chosen.name}</h3><ProfileFields fields={profile.fields} baseVersion={profile.baseVersion.version}/><button onClick={()=>setDialog("profile")}>编辑角色资料</button></>}</div>}
            {reference === "relationships" && <div className="reference-relationship-list">{current.relationships.map(r=><button key={r.id} onClick={()=>{setRelationship(r);setDialog("relationship")}}>{members.find(c=>c.id===r.sourceCharacterId)?.name} {r.direction==="mutual"?"↔":"→"} {members.find(c=>c.id===r.targetCharacterId)?.name}<br/>{r.type}</button>)}</div>}
            </aside>}
          </div>}
          {current && view === "stories" && !u && <UniverseEmpty onCreate={()=>setDialog("universe")}/>}
        </div>
      </aside>
      <AgentConversation
        key={projectId + ":" + universeId}
        scope={agentScope}
        projectName={p?.name}
        universeName={u?.name}
        onCreate={createProject}
        draftRequest={askDraft}
        onSettings={()=>setDialog("settings")}
        onCollapse={()=>setAgentOpen(false)}
        onCanvas={(artifact, agent) => {
          setAgentResult({ artifact, agent });
          setPane("canvas");
        }}
      />
      {dialog === "project" && (
        <Modal
          error={error}
          title="创建 Project"
          onClose={() => !busy && setDialog(null)}
        >
          <form
            className="product-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = dataFrom(e.currentTarget);
              run(async () => {
                const created = await action<{ id: string }>(
                  "createProject",
                  data,
                );
                navigate(created.id, "", "stories");
              });
            }}
          >
            <label>
              项目名称
              <input name="name" required maxLength={150} />
            </label>
            <label>
              项目类型
              <select name="type">
                <option>Fanfiction</option>
                <option>Original Fiction</option>
              </select>
            </label>
            <p className="product-muted">
              只创建项目。Universe、角色和原著参考由你后续添加。
            </p>
            <button disabled={busy} className="product-primary">
              确认创建项目
            </button>
          </form>
        </Modal>
      )}
      {dialog === "settings" && <Modal title="AI 连接" onClose={()=>setDialog(null)}><p>当前版本使用服务端配置的模型，还不支持用户在网页中绑定自己的 API Key。</p><p>在服务端 .env.local 中配置 Provider、模型和密钥，重启后在 AI 面板刷新配置。请勿把密钥发到对话或上传 GitHub。</p><p>未连接 AI 也可以编辑正文、角色、关系和世界设定。本轮不会发送模型请求。</p></Modal>}
      {dialog === "world" && u && <Modal title="编辑世界设定" error={error} onClose={()=>!busy&&setDialog(null)}><form className="product-form" onSubmit={e=>{e.preventDefault();const fields=dataFrom(e.currentTarget);run(async()=>{await action("updateUniverse",{...fields,projectId,universeId,before:{name:u.name,premise:u.premise??"",exclusions:u.exclusions??""}});setDialog(null)})}}><label>世界名称<input name="name" defaultValue={u.name} required maxLength={150}/></label><label>地点、规则与背景<textarea name="premise" defaultValue={u.premise} maxLength={20000} rows={8}/></label><label>不适用的原作资料<textarea name="exclusions" defaultValue={u.exclusions} maxLength={20000}/></label><p>仅修改当前 AU，不改变角色档案、关系或正文。</p><button className="product-primary" disabled={busy}>确认并保存</button></form></Modal>}
      {dialog === "universe" && p && (
        <Modal
          error={error}
          title="创建 Universe"
          onClose={() => !busy && setDialog(null)}
        >
          <form
            className="product-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const created = await action<{ id: string }>("createUniverse", {
                  ...dataFrom(e.currentTarget),
                  projectId,
                });
                navigate(projectId, created.id, "stories");
              });
            }}
          >
            <label>
              Universe 名称
              <input name="name" required maxLength={150} />
            </label>
            <label>
              类型
              <select name="kind">
                <option>General</option>
                <option>Canon</option>
                <option>AU</option>
              </select>
            </label>
            <label>
              世界前提
              <textarea name="premise" maxLength={20000} />
            </label>
            <label>
              不适用的资料
              <textarea name="exclusions" maxLength={20000} />
            </label>
            <p className="product-muted">
              不会自动复制原著或其他 Universe 的关系与背景。
            </p>
            <button disabled={busy} className="product-primary">
              确认创建 Universe
            </button>
          </form>
        </Modal>
      )}
      {(dialog === "character" || dialog === "profile") && u && (
        <Modal
          error={error}
          title={
            dialog === "character" ? "添加角色" : "编辑当前 Universe Profile"
          }
          onClose={() => !busy && setDialog(null)}
        >
          <form
            className="product-form"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = dataFrom(e.currentTarget);
              run(async () => {
                if (dialog === "character")
                  await action("createCharacter", {
                    ...fields,
                    projectId,
                    universeId,
                  });
                else if (chosen && profile)
                  await action("updateProfile", {
                    ...fields,
                    projectId,
                    universeId,
                    characterId: chosen.id,
                    version: profile.profile.version,
                  });
                setDialog(null);
              });
            }}
          >
            <CharacterFields
              character={dialog === "profile" ? chosen : undefined}
              fields={dialog === "profile" ? profile?.fields : undefined}
            />
            <p className="product-muted">
              这是用户创作补充，不是原著事实。仅保存到「{u.name}」。
            </p>
            <button disabled={busy} className="product-primary">
              确认保存角色资料
            </button>
          </form>
        </Modal>
      )}
      {dialog === "relationship" && u && (
        <Modal
          error={error}
          title={relationship ? "关系详情与编辑" : "创建人物关系"}
          onClose={() => !busy && setDialog(null)}
        >
          <form
            className="product-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await action("saveRelationship", {
                  ...dataFrom(e.currentTarget),
                  projectId,
                  universeId,
                  ...(relationship
                    ? { id: relationship.id, version: relationship.version }
                    : {}),
                });
                setDialog(null);
              });
            }}
          >
            <div className="form-pair">
              <label>
                Source Character
                <select
                  name="sourceCharacterId"
                  defaultValue={
                    relationship?.sourceCharacterId ?? endpoints?.[0]
                  }
                >
                  {members.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Target Character
                <select
                  name="targetCharacterId"
                  defaultValue={
                    relationship?.targetCharacterId ??
                    endpoints?.[1] ??
                    members[1]?.id
                  }
                >
                  {members.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              关系类型
              <input
                name="type"
                required
                maxLength={150}
                placeholder="例如：朋友、竞争、单向暗恋"
                defaultValue={relationship?.type}
              />
            </label>
            <label>
              方向
              <select
                name="direction"
                defaultValue={relationship?.direction ?? "directed"}
              >
                <option value="directed">单向 →</option>
                <option value="mutual">双向 ↔</option>
              </select>
            </label>
            <label>
              关系说明
              <textarea
                name="description"
                maxLength={20000}
                defaultValue={relationship?.description}
              />
            </label>
            <p className="product-muted">
              保存到「{u.name}」，不改变其他 Universe。
            </p>
            <button disabled={busy} className="product-primary">
              确认保存关系
            </button>
            {relationship && (
              <button
                type="button"
                disabled={busy}
                className="danger"
                onClick={() => setDialog("deleteRelationship")}
              >
                删除这条关系
              </button>
            )}
          </form>
        </Modal>
      )}
      {dialog === "deleteRelationship" && relationship && (
        <Modal
          error={error}
          title="确认删除关系"
          onClose={() => !busy && setDialog(null)}
        >
          <p>仅删除当前 Universe 的「{relationship.type}」关系，不删除角色。</p>
          <button
            disabled={busy}
            className="product-primary danger"
            onClick={() =>
              run(async () => {
                await action("deleteRelationship", {
                  projectId,
                  universeId,
                  id: relationship.id,
                  version: relationship.version,
                });
                setDialog(null);
              })
            }
          >
            确认删除关系
          </button>
        </Modal>
      )}
    </div>
  );
}
function UniverseEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="product-empty">
      <h3>先创建一个 Universe。</h3>
      <p>角色和关系需要明确的世界范围。可以是原作世界，也可以是你自己的 AU。</p>
      <button onClick={onCreate}>创建 Universe</button>
    </div>
  );
}
function CharacterFields({
  character,
  fields,
}: {
  character?: Character;
  fields?: import("@/lib/domain/entities").EffectiveProfile;
}) {
  return (
    <>
      <label>
        角色名称
        <input
          name="name"
          required
          maxLength={150}
          defaultValue={fields?.identity?.text ?? character?.name}
        />
      </label>
      <label>
        Background
        <textarea
          name="background"
          maxLength={20000}
          defaultValue={fields?.background?.text}
        />
      </label>
      <label>
        Personality
        <textarea
          name="personality"
          maxLength={20000}
          defaultValue={fields?.personality?.text}
        />
      </label>
      <label>
        Speech Style
        <textarea
          name="speech"
          maxLength={20000}
          defaultValue={fields?.speech?.text}
        />
      </label>
    </>
  );
}
