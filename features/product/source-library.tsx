"use client";
import { useEffect, useState, useRef } from "react";
import type {
  OriginalSource,
  SourceSection,
  SourceReference,
} from "@/lib/domain/entities";
import { api, action } from "./api-client";
import { Modal } from "./modal";
export function SourceLibrary({
  projectId,
  sources,
  universeId,
  linkedIds,
  onChanged,
  onError,
}: {
  projectId: string;
  sources: OriginalSource[];
  universeId?: string;
  linkedIds: string[];
  onChanged: () => Promise<void>;
  onError: (e: string) => void;
}) {
  const [localError, setLocalError] = useState("");
  const [adding, setAdding] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<{
      source: OriginalSource;
      sections: SourceSection[];
    } | null>(null),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<SourceReference[]>([]),
    [deleting, setDeleting] = useState(false),
    [editing, setEditing] = useState(false),
    [mode, setMode] = useState("paste");
  const [preview, setPreview] = useState<string | null>(null);
  const generation = useRef(0);
  const source = sources.find((s) => s.id === selected);
  const version = source?.revision;
  useEffect(() => {
    let cancelled = false;
    const g = ++generation.current;
    if (!selected) return;
    api<{ source: OriginalSource; sections: SourceSection[] }>(
      "/api/workspace/sources?" +
        new URLSearchParams({ project: projectId, source: selected }),
    )
      .then((d) => {
        if (!cancelled && g === generation.current) {
          setDetail(d);
          setResults([]);
          setPreview(null);
        }
      })
      .catch((e) => {
        if (!cancelled && g === generation.current) onError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, selected, version, onError]);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setLocalError("");
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setLocalError((e as Error).message);
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("projectId", projectId);
    if (mode === "paste") form.delete("file");
    setBusy(true);
    setLocalError("");
    try {
      const source = await api<OriginalSource>("/api/workspace/sources", {
        method: "POST",
        body: form,
      });
      await onChanged();
      setSelected(source.id);
      setAdding(false);
    } catch (e) {
      setLocalError((e as Error).message);
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="source-library">
      <div className="product-section-heading">
        <div>
          <h3>原著参考资料</h3>
          <p>原著参考与创作资料独立保存。解析完成后，确认结果才能参与检索。</p>
        </div>
        <button
          className="product-primary"
          onClick={() => {
            setLocalError("");
            setAdding(true);
          }}
        >
          添加资料
        </button>
      </div>
      <p className="product-notice">
        支持 UTF-8 TXT、Markdown、粘贴文本和 DOCX 正文。PDF／EPUB
        暂不解析；不处理 DRM，也不做扫描件 OCR。单份资料最多 5 MB。
      </p>
      <div className="source-list">
        {sources.length === 0 ? (
          <div className="product-empty">
            <h3>还没有原著参考。</h3>
            <p>上传你有权使用的资料，或粘贴一段文本。不会自动生成角色设定。</p>
          </div>
        ) : (
          sources.map((s) => (
            <button
              className={selected === s.id ? "selected" : ""}
              key={s.id}
              onClick={() => {
                if (selected !== s.id) setDetail(null);
                setSelected(s.id);
              }}
            >
              <strong>{s.title}</strong>
              <span className={"status status-" + s.status}>{s.status}</span>
              <small>
                {s.author || "未填写作者"} · {s.confirmed ? "已确认" : "未确认"}
              </small>
              {s.error && <small className="error-text">{s.error}</small>}
            </button>
          ))
        )}
      </div>
      {source && detail?.source.id === source.id && (
        <div className="source-detail">
          <div className="product-section-heading">
            <h3>{source.title}</h3>
            <div>
              <button
                onClick={() => {
                  setLocalError("");
                  setEditing(true);
                }}
              >
                编辑信息
              </button>
              <button className="danger" onClick={() => setDeleting(true)}>
                删除资料
              </button>
            </div>
          </div>
          <p>{source.description || "未填写说明"}</p>
          <p className="product-muted">
            {source.sourceType || "文本资料"} ·{" "}
            {source.language || "未填写语言"} · 修订 {source.revision}
          </p>
          {source.statusHistory && (
            <div className="source-status-history" aria-label="实际处理记录">
              {source.statusHistory.map((event, i) => (
                <span key={i}>
                  {event.status} ·{" "}
                  {new Date(event.at).toLocaleTimeString("zh-CN")}
                </span>
              ))}
            </div>
          )}
          {universeId && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={linkedIds.includes(source.id)}
                disabled={busy}
                onChange={(e) =>
                  run(() =>
                    action("linkSources", {
                      projectId,
                      universeId,
                      sourceIds: e.target.checked
                        ? [...linkedIds, source.id]
                        : linkedIds.filter((id) => id !== source.id),
                    }),
                  )
                }
              />
              适用于当前 Universe（仅关联，不复制到创作资料）
            </label>
          )}
          {source.status === "Ready" && !source.confirmed && (
            <button
              disabled={busy}
              className="product-primary"
              onClick={() =>
                run(() =>
                  action("confirmSource", {
                    projectId,
                    sourceId: source.id,
                    revision: source.revision,
                  }),
                )
              }
            >
              确认解析结果，启用检索
            </button>
          )}
          {source.status === "Ready" && (
            <>
              <p className="product-muted">
                已识别 {detail.sections.length}{" "}
                个章节／文本段。没有可靠纸质页码，不显示推测页码。
              </p>
              {source.confirmed && (
                <form
                  className="source-search"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      const d = await api<{ results: SourceReference[] }>(
                        "/api/workspace/sources?" +
                          new URLSearchParams({
                            project: projectId,
                            source: source.id,
                            query,
                          }),
                      );
                      setResults(d.results);
                    } catch (e) {
                      onError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <input
                    aria-label="搜索原著文本"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    maxLength={200}
                    placeholder="输入角色名或关键词"
                  />
                  <button disabled={busy || !query.trim()}>搜索</button>
                </form>
              )}
              {results.map((r) => (
                <button
                  className="reference-result"
                  key={r.id}
                  onClick={() => {
                    setPreview(r.sectionId);
                    requestAnimationFrame(() =>
                      document
                        .getElementById("source-section-" + r.sectionId)
                        ?.scrollIntoView({ block: "nearest" }),
                    );
                  }}
                >
                  <strong>
                    {r.sourceTitle} / {r.sectionTitle}
                  </strong>
                  <span>{r.relevantContext}</span>
                  <small>打开原文位置</small>
                </button>
              ))}
              {source.confirmed && query && results.length === 0 && (
                <p className="product-muted">
                  搜索结果在这里显示。无匹配时不会生成虚构引用。
                </p>
              )}
              <div className="source-section-list">
                {detail.sections.map((section) => (
                  <details
                    id={"source-section-" + section.id}
                    key={section.id}
                    open={preview === section.id}
                  >
                    <summary>
                      {section.title} · {section.text.length} 字符
                    </summary>
                    <pre>{section.text}</pre>
                  </details>
                ))}
              </div>
            </>
          )}
          {source.status === "Failed" && (
            <p className="error-text">
              {source.error} 可删除此资料后重新上传支持的格式。
            </p>
          )}
          {(source.status === "Processing" || source.status === "Uploaded") && (
            <p>
              尚未完成解析。若服务在处理时被中断，请重新上传；不会将未完成资料当作
              Ready。
            </p>
          )}
        </div>
      )}
      {adding && (
        <Modal
          error={localError}
          title="添加原著资料"
          onClose={() => !busy && setAdding(false)}
        >
          <form onSubmit={upload} className="product-form">
            <SourceFields />
            <label>
              接入方式
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="paste">粘贴文本</option>
                <option value="file">上传文件</option>
              </select>
            </label>
            {mode === "paste" ? (
              <label>
                原著文本
                <textarea name="text" required rows={8} />
              </label>
            ) : (
              <label>
                文件
                <input
                  type="file"
                  name="file"
                  required
                  accept=".txt,.md,.markdown,.docx,.pdf,.epub"
                />
              </label>
            )}
            <label className="check-row">
              <input type="checkbox" name="rights" value="yes" required />
              我有权使用这些资料，不上传绕过 DRM 或访问限制取得的内容。
            </label>
            <p className="product-muted">
              仅在当前浏览器会话的服务端私有资料中保存，不公开全文。上传资料仍受原著版权约束。
            </p>
            <button disabled={busy} className="product-primary">
              {busy ? "上传与解析中…" : "上传并解析"}
            </button>
          </form>
        </Modal>
      )}
      {editing && source && (
        <Modal
          error={localError}
          title="编辑原著信息"
          onClose={() => !busy && setEditing(false)}
        >
          <form
            className="product-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(async () => {
                await action("editSource", {
                  projectId,
                  sourceId: source.id,
                  revision: source.revision,
                  title: f.get("title"),
                  author: f.get("author"),
                  sourceType: f.get("sourceType"),
                  language: f.get("language"),
                  description: f.get("description"),
                });
                setEditing(false);
              });
            }}
          >
            <SourceFields source={source} />
            <button disabled={busy} className="product-primary">
              保存信息
            </button>
          </form>
        </Modal>
      )}
      {deleting && source && (
        <Modal
          error={localError}
          title="确认删除原著资料"
          onClose={() => !busy && setDeleting(false)}
        >
          <p>
            删除「{source.title}」将同时移除上传文件、章节文本、检索索引和
            Universe 关联。无法撤销。
          </p>
          <button
            className="product-primary danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await action("deleteSource", {
                  projectId,
                  sourceId: source.id,
                  revision: source.revision,
                  confirmed: true,
                });
                setSelected(null);
                setDetail(null);
                setDeleting(false);
              })
            }
          >
            确认删除全部关联资料
          </button>
        </Modal>
      )}
    </section>
  );
}
function SourceFields({ source }: { source?: OriginalSource }) {
  return (
    <>
      <label>
        Source Title
        <input
          name="title"
          required
          maxLength={150}
          defaultValue={source?.title}
        />
      </label>
      <div className="form-pair">
        <label>
          Author
          <input name="author" maxLength={300} defaultValue={source?.author} />
        </label>
        <label>
          Language
          <input
            name="language"
            maxLength={300}
            placeholder="例如：简体中文"
            defaultValue={source?.language}
          />
        </label>
      </div>
      <label>
        Source Type
        <input
          name="sourceType"
          maxLength={300}
          placeholder="小说 / 剧本 / 官方设定资料"
          defaultValue={source?.sourceType}
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          rows={2}
          maxLength={20000}
          defaultValue={source?.description}
        />
      </label>
    </>
  );
}
