import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import { zipSync, strToU8 } from "fflate";
import { ProductStore } from "../../lib/data/product-store.ts";
const base = "http://127.0.0.1:3000";
let cookie = "";
async function request(path, options = {}) {
  const r = await fetch(base + path, {
    ...options,
    headers: {
      Origin: base,
      ...(cookie ? { Cookie: cookie } : {}),
      ...options.headers,
    },
  });
  const set = r.headers.get("set-cookie");
  if (set && !cookie) cookie = set.split(";")[0];
  const data = await r.json();
  return { r, data };
}
async function act(op, data) {
  const res = await request("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, data }),
  });
  assert.equal(res.r.status, 200, JSON.stringify(res.data));
  return res.data;
}
let token = "";
try {
  const initial = await request("/api/workspace");
  assert.equal(initial.data.projects.length, 0);
  token = cookie.split("=")[1];
  const p = await act("createProject", {
    name: "HTTP验收项目",
    type: "Fanfiction",
  });
  const u = await act("createUniverse", {
    projectId: p.id,
    name: "自建世界",
    kind: "General",
    premise: "",
    exclusions: "",
  });
  async function upload(name, bytes, type) {
    const form = new FormData();
    for (const [k, v] of Object.entries({
      projectId: p.id,
      title: name,
      author: "测试",
      sourceType: "参考",
      language: "zh",
      description: "",
      rights: "yes",
    }))
      form.set(k, v);
    form.set("file", new Blob([bytes], { type }), name);
    const result = await request("/api/workspace/sources", {
      method: "POST",
      body: form,
    });
    assert.equal(result.r.status, 200, JSON.stringify(result.data));
    return result.data;
  }
  const md = await upload(
    "参考.md",
    strToU8("# 第一节\n角色甲重视承诺。\n# 第二节\n角色乙更关注风险。"),
    "text/markdown",
  );
  assert.equal(md.status, "Ready");
  assert.deepEqual(
    md.statusHistory.map((e) => e.status),
    ["Uploaded", "Processing", "Ready"],
  );
  const txt = await upload(
    "参考.txt",
    strToU8("第一章\n正常上传的 TXT 正文"),
    "text/plain",
  );
  assert.equal(txt.status, "Ready");
  const docx = await upload(
    "参考.docx",
    zipSync({
      "word/document.xml": strToU8(
        '<w:document xmlns:w="urn:test"><w:body><w:p><w:r><w:t>DOCX上传正文</w:t></w:r></w:p></w:body></w:document>',
      ),
    }),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.equal(docx.status, "Ready");
  const pdf = await upload(
    "扫描.pdf",
    strToU8("%PDF-1.7 unsupported"),
    "application/pdf",
  );
  assert.equal(pdf.status, "Failed");
  await act("confirmSource", {
    projectId: p.id,
    sourceId: md.id,
    revision: md.revision,
  });
  const result = await request(
    "/api/workspace/sources?" +
      new URLSearchParams({ project: p.id, source: md.id, query: "承诺" }),
  );
  assert.equal(result.data.results.length, 1);
  assert.match(result.r.headers.get("cache-control"), /no-store/);
  assert.equal(result.data.results[0].sectionTitle, "第一节");
  const metadata = await request(
    "/api/workspace/sources?" +
      new URLSearchParams({ project: p.id, source: md.id }),
  );
  assert.equal(metadata.data.sections.length, 2);
  assert.equal(metadata.data.document[0].fileName, "参考.md");
  const other = await act("createProject", {
    name: "其他项目",
    type: "Original Fiction",
  });
  const denied = await request(
    "/api/workspace/sources?" +
      new URLSearchParams({ project: other.id, source: md.id }),
  );
  assert.equal(denied.r.status, 404);
  const noCookie = await fetch(base + "/api/workspace?project=" + p.id);
  assert.equal(noCookie.status, 404);
  const csrf = await request("/api/workspace", {
    method: "POST",
    headers: {
      Origin: "https://different.example",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      op: "createProject",
      data: { name: "不应保存", type: "Fanfiction" },
    }),
  });
  assert.equal(csrf.r.status, 400);
  const badMimeForm = new FormData();
  badMimeForm.set("projectId", p.id);
  badMimeForm.set("title", "bad");
  badMimeForm.set("rights", "yes");
  badMimeForm.set("file", new Blob(["bad"], { type: "text/html" }), "bad.txt");
  assert.equal(
    (
      await request("/api/workspace/sources", {
        method: "POST",
        body: badMimeForm,
      })
    ).r.status,
    400,
  );
  const tooBig = await request("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "x".repeat(300001),
  });
  assert.equal(tooBig.r.status, 400);
  const confirmed = metadata.data.source;
  await act("deleteSource", {
    projectId: p.id,
    sourceId: md.id,
    revision: confirmed.revision,
    confirmed: true,
  });
  assert.equal(
    (
      await request(
        "/api/workspace/sources?" +
          new URLSearchParams({ project: p.id, source: md.id }),
      )
    ).r.status,
    404,
  );
  const reloaded = await request(
    "/api/workspace?" + new URLSearchParams({ project: p.id, universe: u.id }),
  );
  assert.equal(reloaded.data.sources.length, 3);
  assert.equal(reloaded.data.characters.length, 0);
  console.log(
    "PASS: empty session; Project/Universe; real multipart TXT/MD/DOCX; PDF Failed; confirmation/search/reference; cross-project and cross-session denial; CSRF/MIME/size checks; cascade deletion; persisted reload.",
  );
} finally {
  if (token) {
    const store = new ProductStore(token);
    await store.transaction((s) => {
      s.projects = [];
      s.universes = [];
      s.sources = [];
      s.documents = [];
      s.sections = [];
      s.chunks = [];
      s.universeSources = [];
    });
    const file = join(
      resolve(".data/product"),
      createHash("sha256").update(token).digest("hex") + ".json",
    );
    const current = JSON.parse(await fs.readFile(file, "utf8"));
    if (current.projects.length === 0) await fs.unlink(file);
  }
}
