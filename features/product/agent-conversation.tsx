"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Plus, RotateCw } from "lucide-react";
import { api } from "./api-client";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  AgentScope,
  Conversation,
  AgentMessage,
  AgentRun,
  CanvasArtifact,
  Proposal,
} from "@/lib/agent/contracts";
export type AgentSnapshot = {
  conversations: Conversation[];
  messages: AgentMessage[];
  runs: AgentRun[];
  artifacts: CanvasArtifact[];
  proposals: Proposal[];
  configuration: {
    configured: boolean;
    model: string | null;
    label?: string;
    provider?: string;
    error?: string;
    privacyNotice?: string;
  };
};
export async function agentRequest<T>(
  op: string,
  scope: AgentScope,
  data: Record<string, unknown> = {},
) {
  return api<T>("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, scope, ...data }),
  });
}
export function AgentConversation({
  scope,
  projectName,
  universeName,
  onCreate,
  onCanvas,
  draftRequest,
  onSettings,
  onCollapse,
}: {
  scope: AgentScope | null;
  projectName?: string;
  universeName?: string;
  onCreate: () => void;
  draftRequest?: {id:number;text:string}|null;
  onSettings: () => void;
  onCollapse: () => void;
  onCanvas: (artifact: CanvasArtifact, snapshot: AgentSnapshot) => void;
}) {
  const router = useRouter(),
    params = useSearchParams();
  const initialConversation = useRef(params.get("conversation"));
  function activate(id: string) {
    setSelected(id);
    const q = new URLSearchParams(params.toString());
    q.set("conversation", id);
    router.replace("/workspace?" + q.toString(), { scroll: false });
  }
  const [snapshot, setSnapshot] = useState<AgentSnapshot | null>(null),
    [selected, setSelected] = useState(""),
    [draft, setDraft] = useState(draftRequest?.text ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [consent, setConsent] = useState(false);
  const [lastRequest, setLastRequest] = useState(draftRequest?.id);
  if(draftRequest && draftRequest.id !== lastRequest){setLastRequest(draftRequest.id);setDraft(draftRequest.text);}

  const alive = useRef(true);
  const refresh = useCallback(async () => {
    if (!scope) return null;
    const data = await api<AgentSnapshot>(
      "/api/agent?" +
        new URLSearchParams({
          project: scope.projectId,
          universe: scope.universeId,
        }),
    );
    if (alive.current) setSnapshot(data);
    return data;
  }, [scope]);
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    if (scope)
      refresh()
        .then((data) => {
          if (!cancelled && data)
            setSelected(
              data.conversations.find(
                (c) => c.id === initialConversation.current,
              )?.id ??
                data.conversations.at(-1)?.id ??
                "",
            );
        })
        .catch((e) => {
          if (!cancelled) setError(e.message);
        });
    return () => {
      cancelled = true;
      alive.current = false;
    };
  }, [refresh, scope]);
  const runs =
    snapshot?.runs.filter((r) => r.conversationId === selected) ?? [];
  const running = runs.some((r) => r.status === "Running");
  const messages =
    snapshot?.messages.filter((m) => m.conversationId === selected) ?? [];
  useEffect(() => {
    if (!busy && !running) return;
    const timer = setInterval(() => {
      refresh().catch(() => {});
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, running, refresh]);
  async function newConversation() {
    if (!scope) return;
    setError("");
    try {
      const c = await agentRequest<Conversation>("create", scope);
      await refresh();
      if (alive.current) activate(c.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function send(text = draft) {
    if (!scope || busy || running) return;
    setError("");
    if(!snapshot?.configuration.configured){setError("尚未连接 AI。请在设置中配置模型，文稿编辑不受影响。");return;}
    if(!consent){setError("请先同意将相关资料发送给模型服务商。");return;}
    setBusy(true);
    try {
      let conversationId = selected;
      if (!conversationId) {
        conversationId = (await agentRequest<Conversation>("create", scope)).id;
        if (alive.current) activate(conversationId);
      }
      await agentRequest("send", scope, { conversationId, text, consent });
      if (alive.current) setDraft("");
      const data = await refresh();
      if (data && alive.current) {
        const newest = data.artifacts
          .filter((a) => a.conversationId === conversationId)
          .at(-1);
        if (newest) onCanvas(newest, data);
      }
    } catch (e) {
      if (alive.current) {
        setError((e as Error).message);
        await refresh().catch(() => {});
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <main id="product-conversation" className="product-conversation">
      <header>
        <span>AI 助手</span>
        <div className="workspace-header-actions"><button onClick={onSettings}>AI 连接</button><button onClick={onCollapse} aria-label="收起 AI 助手">收起</button></div>
      </header>
      <div className="conversation-context">
        <strong>{projectName ?? "尚未选择项目"}</strong>
        <span>{universeName ?? "尚未选择 Universe"}</span>
      </div>
      {!scope ? (
        <div className="conversation-body">
          <span className="conversation-symbol">✳</span>
          <h1>从你的项目开始。</h1>
          <p>
            先创建项目和 Universe，再与 Agent 对话。不会自动加载任何作品或角色。
          </p>
          <button className="product-primary" onClick={onCreate}>
            创建项目
          </button>
        </div>
      ) : (
        <>
          <div className="agent-chat-toolbar">
            <select
              aria-label="选择对话"
              value={selected}
              disabled={busy || running}
              onChange={(e) => activate(e.target.value)}
            >
              <option value="">新任务</option>
              {snapshot?.conversations.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <button
              onClick={newConversation}
              disabled={busy || running}
              title="新建对话"
              aria-label="新建对话"
            >
              <Plus size={15} />
            </button>
            <button
              onClick={() => refresh().catch((e) => setError(e.message))}
              title="刷新配置与状态"
              aria-label="刷新配置与状态"
            >
              <RotateCw size={15} />
            </button>
          </div>
          <div className="conversation-body agent-messages">
            {messages.length === 0 && (
              <>
                <h1>写到哪里，聊到哪里。</h1>
                <p>
                  告诉 AI 你卡在哪里，或选中文字再提问。连接模型后，可读取当前 AU 的角色、关系与章节；修改由你确认。
                </p>
              </>
            )}
            {messages.map((m) => (
              <article key={m.id} className={"agent-message message-" + m.role}>
                <strong>{m.role === "user" ? "你" : "Fandori"}</strong>
                <p>{m.text}</p>
              </article>
            ))}
            {runs.map((run) => (
              <details
                key={run.id}
                className="agent-run"
                open={run.status !== "Completed"}
              >
                <summary>
                  {run.status === "Running"
                    ? "任务运行中"
                    : run.status === "Failed"
                      ? "任务失败"
                      : "任务完成"}{" "}
                  · {run.tools.length} 次工具调用
                </summary>
                {run.error && (
                  <p role="alert" className="error-text">
                    {run.error}
                  </p>
                )}
                {run.tools.map((tool) => (
                  <details key={tool.id}>
                    <summary>
                      {tool.name} · {tool.status}
                    </summary>
                    <p className="product-muted">证据 ID：{tool.id}</p>
                    {tool.error ? (
                      <p className="error-text">{tool.error}</p>
                    ) : (
                      <pre>
                        {JSON.stringify(tool.result ?? tool.arguments, null, 2)}
                      </pre>
                    )}
                  </details>
                ))}
                <p className="product-muted">
                  Token：输入 {run.usage.input} / 输出 {run.usage.output}
                </p>
                {run.status === "Failed" && (
                  <button
                    disabled={
                      busy ||
                      running ||
                      !consent ||
                      !snapshot?.configuration.configured
                    }
                    onClick={() =>
                      send(
                        messages.find(
                          (m) => m.runId === run.id && m.role === "user",
                        )?.text ?? draft,
                      )
                    }
                  >
                    重新发送此任务（可能产生新的 API 费用）
                  </button>
                )}
              </details>
            ))}
            {snapshot?.artifacts
              .filter((a) => a.conversationId === selected)
              .map((a) => (
                <button
                  key={a.id}
                  className="agent-artifact-link"
                  onClick={() => onCanvas(a, snapshot)}
                >
                  查看结果：{a.title}
                </button>
              ))}
            {error && (
              <p role="alert" className="product-error">
                {error}
              </p>
            )}
          </div>
          <form
            className="conversation-composer"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <label htmlFor="agent-live-task">创作任务</label>
            <textarea
              id="agent-live-task"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={8000}
              rows={3}
              placeholder="告诉 AI 你卡在哪里，或选中文字再提问。"
              disabled={busy || running}
            />
            <label className="check-row">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              同意将当前对话及工具读取的相关资料发送给{" "}
              {snapshot?.configuration.label ?? "模型服务商"}。
            </label>
            <p className="product-muted">
              {snapshot?.configuration.privacyNotice}
            </p>
            <div>
              <span>{draft.length} / 8000</span>
              <button
                type="submit"
                disabled={
                  !draft.trim() ||
                  busy ||
                  running
                }
                aria-label="发送创作任务"
              >
                <ArrowUp size={18} />
              </button>
            </div>
            <p>
              {busy || running
                ? "模型与工具实际运行中。切换 Universe 不会把任务转移到其他世界。"
                : "修改先进入提案预览，不自动覆盖角色、关系或正文。"}
            </p>
          </form>
        </>
      )}
    </main>
  );
}
