"use client";
import { useState } from "react";
import { agentRequest, type AgentSnapshot } from "./agent-conversation";
import { api, type ProductSnapshot } from "./api-client";
import { Modal } from "./modal";
import { RelationshipMap } from "./relationship-map";
import type {
  CanvasArtifact,
  AgentScope,
  Proposal,
} from "@/lib/agent/contracts";
import type {
  Character,
  Relationship,
  NodePosition,
  SourceReference,
  SourceSection,
} from "@/lib/domain/entities";
export function AgentCanvas({
  artifact,
  agent,
  snapshot,
  onSaved,
  onClose,
}: {
  artifact: CanvasArtifact;
  agent: AgentSnapshot;
  snapshot: ProductSnapshot;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [inspection, setInspection] = useState<{
    title: string;
    data: unknown;
  } | null>(null);
  const graph =
    artifact.kind === "Relationship Map"
      ? (artifact.references?.[0] as
          | {
              characters: Character[];
              relationships: Relationship[];
              positions: NodePosition[];
            }
          | undefined)
      : undefined;
  const scope: AgentScope = {
    projectId: snapshot.project!.id,
    universeId: snapshot.universe!.id,
  };
  const [proposal, setProposal] = useState<Proposal | null>(
    () =>
      agent.proposals.find(
        (p) =>
          p.id ===
          (artifact.references?.[0] as { proposalId?: string })?.proposalId,
      ) ?? null,
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<{
      token: string;
      revision: number;
      before: unknown;
      after: unknown;
    } | null>(null),
    [editing, setEditing] = useState(false),
    [title, setTitle] = useState(proposal?.title ?? ""),
    [payload, setPayload] = useState(() => {
      if (!proposal) return "";
      const { projectId, universeId, ...data } = proposal.action.data;
      void projectId;
      void universeId;
      return JSON.stringify(data, null, 2);
    }),
    [section, setSection] = useState<SourceSection | null>(null);
  const evidence =
    agent.runs
      .find((r) => r.id === artifact.runId)
      ?.tools.filter((t) => artifact.evidenceIds.includes(t.id)) ?? [];
  async function act(op: "preview" | "confirm" | "reject" | "edit") {
    if (!proposal) return;
    setBusy(true);
    setError("");
    try {
      const result = await agentRequest<{
        token: string;
        revision: number;
        before: unknown;
        after: unknown;
      }>(op, scope, {
        proposalId: proposal.id,
        revision: proposal.revision,
        ...(op === "confirm" ? { token: preview?.token } : {}),
        ...(op === "edit"
          ? { payload: { title, data: JSON.parse(payload) } }
          : {}),
      });
      if (op === "preview") setPreview(result);
      if (op === "edit") {
        setProposal({
          ...proposal,
          title,
          revision: result.revision,
          action: {
            op: proposal.action.op,
            data: { ...JSON.parse(payload), ...scope },
          },
        });
        setEditing(false);
        setPreview(null);
      }
      if (op === "reject") setProposal({ ...proposal, status: "Rejected" });
      if (op === "confirm") {
        setProposal({ ...proposal, status: "Applied" });
        setPreview(null);
        await onSaved();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="agent-result">
      <div className="product-section-heading">
        <div>
          <span className="product-muted">{artifact.kind} · 临时分析</span>
          <h2>{artifact.title}</h2>
        </div>
        <button onClick={onClose}>返回项目资料</button>
      </div>
      <p className="agent-result-text">{artifact.content}</p>
      {artifact.kind === "Relationship Map" && (
        <RelationshipMap
          characters={
            graph?.characters ??
            snapshot.characters.filter((c) => snapshot.profiles[c.id])
          }
          relationships={graph?.relationships ?? snapshot.relationships}
          positions={graph?.positions ?? snapshot.positions}
          readOnly
          onCharacter={(id) =>
            setInspection({ title: "角色资料", data: snapshot.profiles[id] })
          }
          onRelationship={(id) =>
            setInspection({
              title: "关系详情",
              data: snapshot.relationships.find((r) => r.id === id),
            })
          }
          onConnect={() => {}}
          onPositions={() => {}}
        />
      )}
      {artifact.kind === "Source References" &&
        ((artifact.references as SourceReference[]) ?? []).map((ref) => (
          <div className="agent-reference" key={ref.id}>
            <strong>
              {ref.sourceTitle} / {ref.sectionTitle}
            </strong>
            <p>{ref.relevantContext}</p>
            <button
              onClick={async () => {
                try {
                  const data = await api<SourceSection>(
                    "/api/workspace/sources?" +
                      new URLSearchParams({
                        project: scope.projectId,
                        source: ref.sourceId,
                        section: ref.sectionId,
                      }),
                  );
                  setSection({ ...data, text: data.text.slice(0, 6000) });
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              查看来源段落
            </button>
          </div>
        ))}
      {evidence.map((t) => (
        <details className="agent-evidence" key={t.id}>
          <summary>依据：{t.name}</summary>
          <pre>{JSON.stringify(t.result, null, 2)}</pre>
        </details>
      ))}
      {proposal && (
        <div className="proposal-controls">
          <strong>
            {proposal.status === "Applied"
              ? "已确认并保存"
              : proposal.status === "Rejected"
                ? "已拒绝"
                : "待确认修改"}
          </strong>
          <p>
            操作：{proposal.action.op} · 版本 {proposal.revision}
          </p>
          <pre>{JSON.stringify(proposal.action.data, null, 2)}</pre>
          {proposal.status === "Pending" && (
            <div>
              <button disabled={busy} onClick={() => act("preview")}>
                Accept · 查看保存预览
              </button>
              <button disabled={busy} onClick={() => setEditing(true)}>
                Edit · 编辑提案
              </button>
              <button disabled={busy} onClick={() => act("reject")}>
                Reject · 拒绝
              </button>
            </div>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="product-error">
          {error}
        </p>
      )}
      {preview && (
        <Modal
          title="确认正式修改"
          error={error}
          onClose={() => !busy && setPreview(null)}
        >
          <p>
            只执行以下操作，保存到当前 Project /
            Universe。角色、关系或正文的其他部分不会自动修改。
          </p>
          <h3>修改前</h3>
          <pre className="proposal-json">
            {JSON.stringify(preview.before, null, 2)}
          </pre>
          <h3>修改后</h3>
          <pre className="proposal-json">
            {JSON.stringify(preview.after, null, 2)}
          </pre>
          <button
            className="product-primary"
            disabled={busy}
            onClick={() => act("confirm")}
          >
            确认保存此版本
          </button>
        </Modal>
      )}
      {editing && (
        <Modal
          title="编辑待确认提案"
          error={error}
          onClose={() => !busy && setEditing(false)}
        >
          <form
            className="product-form"
            onSubmit={(e) => {
              e.preventDefault();
              act("edit");
            }}
          >
            <label>
              提案标题
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={150}
              />
            </label>
            <label>
              修改字段（JSON）
              <textarea
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                rows={12}
                required
              />
            </label>
            <p className="product-muted">
              编辑仍不保存正式资料。之后需要重新预览并确认。
            </p>
            <button className="product-primary" disabled={busy}>
              保存提案新版本
            </button>
          </form>
        </Modal>
      )}
      {inspection && (
        <Modal title={inspection.title} onClose={() => setInspection(null)}>
          <pre className="proposal-json">
            {JSON.stringify(inspection.data, null, 2)}
          </pre>
        </Modal>
      )}
      {section && (
        <Modal title={section.title} onClose={() => setSection(null)}>
          <pre className="proposal-json">{section.text}</pre>
          <p className="product-muted">
            显示最多 6000 字符；原著段落不是 AI 推断。
          </p>
        </Modal>
      )}
    </section>
  );
}
