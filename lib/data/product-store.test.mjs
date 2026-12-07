import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { zipSync, strToU8 } from "fflate";
import { ProductStore } from "./product-store.ts";
import { createProductRepository } from "./product-repository.ts";
import {
  applyProductAction,
  readProductWorkspace,
  uploadSource,
} from "../server/product-service.ts";
import { parseDocument } from "../sources/parse-document.ts";
await mkdir(resolve("work/tests"), { recursive: true });
async function fixture(t) {
  const root = await mkdtemp(resolve("work/tests/store-"));
  t.after(async () => {
    const base = resolve("work/tests") + "/";
    assert.ok(
      root.replaceAll("\\", "/").startsWith(base.replaceAll("\\", "/")),
    );
    await rm(root, { recursive: true, force: true });
  });
  return { root, store: new ProductStore("a".repeat(64), root) };
}
const act = (store, op, data) => applyProductAction(store, { op, data });
async function setup(store) {
  const p = await act(store, "createProject", {
    name: "我的项目",
    type: "Fanfiction",
  });
  const u = await act(store, "createUniverse", {
    projectId: p.id,
    name: "主世界",
    kind: "Canon",
    premise: "",
    exclusions: "",
  });
  return { p, u };
}
const meta = {
  title: "参考文本",
  author: "作者",
  sourceType: "小说",
  language: "zh-CN",
  description: "测试",
};
test("empty product has no Demo or implicit Universe; sessions isolate and restart persists", async (t) => {
  const { store, root } = await fixture(t);
  const empty = await readProductWorkspace(store);
  assert.equal(empty.projects.length, 0);
  const p = await act(store, "createProject", {
    name: "自己的项目",
    type: "Original Fiction",
  });
  assert.equal((await store.read()).universes.length, 0);
  assert.equal(
    (await new ProductStore("a".repeat(64), root).read()).projects[0].id,
    p.id,
  );
  assert.equal(
    (await new ProductStore("b".repeat(64), root).read()).projects.length,
    0,
  );
  assert.throws(() => new ProductStore("../escape", root));
});
test("concurrent writes do not lose projects; failed operations do not persist", async (t) => {
  const { store } = await fixture(t);
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      act(store, "createProject", { name: "项目" + i, type: "Fanfiction" }),
    ),
  );
  assert.equal((await store.read()).projects.length, 8);
  const before = JSON.stringify(await store.read());
  await assert.rejects(() =>
    act(store, "createUniverse", {
      projectId: "outside",
      name: "坏关联",
      kind: "AU",
      premise: "",
      exclusions: "",
    }),
  );
  assert.equal(JSON.stringify(await store.read()), before);
});
test("profiles and relationships are isolated by project and Universe with optimistic checks", async (t) => {
  const { store } = await fixture(t);
  const { p, u } = await setup(store);
  const au = await act(store, "createUniverse", {
    projectId: p.id,
    name: "现代",
    kind: "AU",
    premise: "",
    exclusions: "",
  });
  const c1 = await act(store, "createCharacter", {
    projectId: p.id,
    universeId: u.id,
    name: "甲",
    background: "原作背景",
    personality: "",
    speech: "",
  });
  const c2 = await act(store, "createCharacter", {
    projectId: p.id,
    universeId: u.id,
    name: "乙",
    background: "",
    personality: "",
    speech: "",
  });
  await act(store, "joinCharacter", {
    projectId: p.id,
    universeId: au.id,
    characterId: c1.id,
  });
  const repo = createProductRepository(store);
  const profile = await repo.getCharacterProfile(
    { projectId: p.id, universeId: au.id },
    c1.id,
  );
  await act(store, "updateProfile", {
    projectId: p.id,
    universeId: au.id,
    characterId: c1.id,
    version: profile.version,
    name: "甲",
    background: "AU背景",
    personality: "",
    speech: "",
  });
  assert.equal(
    (
      await repo.getResolvedCharacterProfile(
        { projectId: p.id, universeId: u.id },
        c1.id,
      )
    ).fields.background.text,
    "原作背景",
  );
  await assert.rejects(() =>
    act(store, "updateProfile", {
      projectId: p.id,
      universeId: au.id,
      characterId: c1.id,
      version: profile.version,
      name: "甲",
      background: "旧版本",
      personality: "",
      speech: "",
    }),
  );
  const args = {
    projectId: p.id,
    universeId: u.id,
    sourceCharacterId: c1.id,
    targetCharacterId: c2.id,
    type: "朋友",
    direction: "mutual",
    description: "同学",
  };
  const r = await act(store, "saveRelationship", args);
  await assert.rejects(() =>
    act(store, "saveRelationship", {
      ...args,
      sourceCharacterId: c2.id,
      targetCharacterId: c1.id,
    }),
  );
  await assert.rejects(() =>
    act(store, "saveRelationship", { ...args, universeId: au.id }),
  );
  assert.equal(
    (await repo.listRelationships({ projectId: p.id, universeId: au.id }))
      .length,
    0,
  );
  await act(store, "savePositions", {
    projectId: p.id,
    universeId: u.id,
    positions: [{ characterId: c1.id, x: 120, y: 200 }],
  });
  assert.equal(
    (await repo.listNodePositions({ projectId: p.id, universeId: u.id }))[0].x,
    120,
  );
  await act(store, "deleteRelationship", {
    projectId: p.id,
    universeId: u.id,
    id: r.id,
    version: r.version,
  });
  assert.equal(
    (await repo.listRelationships({ projectId: p.id, universeId: u.id }))
      .length,
    0,
  );
});
test("real Markdown parsing creates sections, chunks and verifiable confirmed search references", async (t) => {
  const { store } = await fixture(t);
  const { p, u } = await setup(store);
  const source = await uploadSource(
    store,
    p.id,
    meta,
    strToU8("# 第一章\n甲在图书馆。\n# 第二章\n甲认识乙。"),
    "参考.md",
    "md",
  );
  assert.equal(source.status, "Ready");
  assert.deepEqual(
    source.statusHistory.map((e) => e.status),
    ["Uploaded", "Processing", "Ready"],
  );
  assert.equal(source.confirmed, false);
  const repo = createProductRepository(store);
  assert.equal(
    (await repo.searchSource({ projectId: p.id }, source.id, "甲")).length,
    0,
  );
  await act(store, "confirmSource", {
    projectId: p.id,
    sourceId: source.id,
    revision: source.revision,
  });
  const results = await repo.searchSource({ projectId: p.id }, source.id, "甲");
  assert.equal(results.length, 2);
  assert.equal(results[0].pageNumber, undefined);
  assert.equal(
    (
      await repo.getSourceSection(
        { projectId: p.id },
        source.id,
        results[0].sectionId,
      )
    ).title,
    "第一章",
  );
  assert.equal(
    (
      await repo.getSourceReference(
        { projectId: p.id },
        source.id,
        results[0].id,
      )
    ).sourceTitle,
    meta.title,
  );
  assert.equal((await store.read()).profiles.length, 0);
  await act(store, "linkSources", {
    projectId: p.id,
    universeId: u.id,
    sourceIds: [source.id],
  });
  assert.equal((await store.read()).universeSources.length, 1);
  const ready = await repo.getSourceMetadata({ projectId: p.id }, source.id);
  await act(store, "deleteSource", {
    projectId: p.id,
    sourceId: source.id,
    revision: ready.revision,
    confirmed: true,
  });
  const s = await store.read();
  for (const key of [
    "sources",
    "documents",
    "sections",
    "chunks",
    "universeSources",
  ])
    assert.equal(s[key].length, 0);
});
test("cross-project source reads, links and deletes are denied", async (t) => {
  const { store } = await fixture(t);
  const { p } = await setup(store);
  const second = await setup(store);
  const source = await uploadSource(
    store,
    p.id,
    meta,
    strToU8("参考内容"),
    "a.txt",
    "txt",
  );
  const repo = createProductRepository(store);
  assert.equal(
    await repo.getSourceMetadata({ projectId: second.p.id }, source.id),
    null,
  );
  assert.deepEqual(
    await repo.searchSource({ projectId: second.p.id }, source.id, "内容"),
    [],
  );
  await assert.rejects(() =>
    act(store, "linkSources", {
      projectId: second.p.id,
      universeId: second.u.id,
      sourceIds: [source.id],
    }),
  );
  await assert.rejects(() =>
    act(store, "deleteSource", {
      projectId: second.p.id,
      sourceId: source.id,
      revision: source.revision,
      confirmed: true,
    }),
  );
});
test("unsupported or unreadable uploads persist Failed, never a fake Ready", async (t) => {
  const { store } = await fixture(t);
  const { p } = await setup(store);
  for (const format of ["pdf", "epub"]) {
    const source = await uploadSource(
      store,
      p.id,
      meta,
      strToU8("not parsed"),
      "a." + format,
      format,
    );
    assert.equal(source.status, "Failed");
    assert.deepEqual(
      source.statusHistory.map((e) => e.status),
      ["Uploaded", "Processing", "Failed"],
    );
    assert.match(source.error, /尚未支持/);
  }
  const source = await uploadSource(
    store,
    p.id,
    meta,
    new Uint8Array([255, 0]),
    "bad.txt",
    "txt",
  );
  assert.equal(source.status, "Failed");
  assert.equal((await store.read()).sections.length, 0);
});
test("DOCX parses actual paragraphs; rejects wrong signature and dangerous XML", () => {
  const valid = zipSync({
    "word/document.xml": strToU8(
      '<w:document xmlns:w="urn:test"><w:body><w:p><w:r><w:t>第一段</w:t></w:r></w:p><w:p><w:r><w:t>第二段 &amp; 内容</w:t></w:r></w:p></w:body></w:document>',
    ),
  });
  assert.equal(parseDocument(valid, "docx")[0].text, "第一段\n第二段 & 内容");
  assert.throws(() => parseDocument(strToU8("fake"), "docx"));
  const dangerous = zipSync({
    "word/document.xml": strToU8(
      '<!DOCTYPE root [<!ENTITY secret "bad">]><root/>',
    ),
  });
  assert.throws(() => parseDocument(dangerous, "docx"));
  assert.throws(() =>
    parseDocument(new Uint8Array(5 * 1024 * 1024 + 1), "txt"),
  );
});

test("empty Markdown body and disguised PDF are not parsed as text", () => {
  assert.throws(() => parseDocument(strToU8("# Only a title"), "md"));
  assert.throws(() => parseDocument(strToU8("%PDF-1.7 binary"), "txt"));
});

test("manual chapter edits persist, reject stale versions and isolate AU; world edits check scope and stale snapshots", async (t) => {
 const {store}=await fixture(t);const {p,u}=await setup(store);
 const au=await act(store,"createUniverse",{projectId:p.id,name:"独立AU",kind:"AU",premise:"",exclusions:""});
 const story=await act(store,"createStory",{projectId:p.id,universeId:u.id,title:"我的故事"});
 const c=await act(store,"createChapter",{projectId:p.id,universeId:u.id,storyId:story.id,title:"第一章",body:"正文"});
 await act(store,"updateChapter",{projectId:p.id,universeId:u.id,chapterId:c.id,version:1,title:"第一章",body:"编辑后正文"});
 await assert.rejects(()=>act(store,"updateChapter",{projectId:p.id,universeId:u.id,chapterId:c.id,version:1,title:"第一章",body:"过期覆盖"}));
 await assert.rejects(()=>act(store,"updateChapter",{projectId:p.id,universeId:au.id,chapterId:c.id,version:2,title:"第一章",body:"跨AU"}));
 assert.equal((await store.read()).chapters[0].body,"编辑后正文");
 const before={name:u.name,premise:"",exclusions:""};
 await act(store,"updateUniverse",{projectId:p.id,universeId:u.id,name:u.name,premise:"港口城市",exclusions:"魔法",before});
 await assert.rejects(()=>act(store,"updateUniverse",{projectId:p.id,universeId:u.id,name:u.name,premise:"过期",exclusions:"",before}));
 await assert.rejects(()=>act(store,"updateUniverse",{projectId:"other",universeId:u.id,name:u.name,premise:"越权",exclusions:"",before}));
 assert.equal((await store.read()).universes.find(x=>x.id===u.id).premise,"港口城市");
 assert.equal((await store.read()).universes.find(x=>x.id===au.id).premise,"");
});
