import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { ProductStore } from "../data/product-store.ts";
import { uploadSource } from "../server/product-service.ts";
import { contextFingerprint } from "./context-builder.ts";
import { applyProductAction } from "../server/product-service.ts";
import { createConversation, conversationState } from "./conversations.ts";
import { runAgent } from "./orchestrator.ts";
import { proposalAction } from "./actions.ts";
import { executeTool, modelTools } from "./tools.ts";
import { createOpenAIProvider } from "./providers/openai-provider.ts";
await mkdir(resolve("work/tests"), { recursive: true });
const act = (s, op, data) => applyProductAction(s, { op, data });
async function setup(t) {
  const root = await mkdtemp(resolve("work/tests/agent-"));
  t.after(async () => {
    assert.ok(root.startsWith(resolve("work/tests")));
    await rm(root, { recursive: true, force: true });
  });
  const store = new ProductStore("c".repeat(64), root);
  const p = await act(store, "createProject", {
    name: "用户实际创建的测试项目",
    type: "Original Fiction",
  });
  const u = await act(store, "createUniverse", {
    projectId: p.id,
    name: "自建宇宙",
    kind: "General",
    premise: "现代",
    exclusions: "",
  });
  const scope = { projectId: p.id, universeId: u.id };
  const character = await act(store, "createCharacter", {
    ...scope,
    name: "自建角色",
    background: "自己的背景",
    personality: "谨慎",
    speech: "直接",
  });
  const story = await act(store, "createStory", {
    ...scope,
    title: "自己的故事",
  });
  const chapters = [];
  for (let n = 1; n <= 3; n++)
    chapters.push(
      await act(store, "createChapter", {
        ...scope,
        storyId: story.id,
        title: "第" + n + "章",
        body: "用户正文" + n,
      }),
    );
  const conversation = await createConversation(store, scope);
  return { root, store, scope, character, chapters, conversation };
}
const call = (name, args, n) => ({
  type: "function_call",
  name,
  arguments: JSON.stringify(args),
  call_id: "call_" + n,
  id: "fc_" + n,
  status: "completed",
});
const reply = (output) => ({
  output,
  text: "",
  usage: { input: 5, output: 3 },
});
/** Test double only. This is not a Demo provider and is never available in the app.
 * Verifies actual local tools/confirmation with model transport substituted.
 */
async function createPending(f) {
  let step = 0;
  const provider = {
    async respond(request) {
      step++;
      if (step === 1)
        return reply([
          call("get_character_profile", { characterId: f.character.id }, 1),
          call("get_story_chapters", {}, 2),
        ]);
      if (step === 2) {
        const results = request.input
          .filter((i) => i.type === "function_call_output")
          .map((i) => JSON.parse(i.output));
        assert.equal(results[0].data.fields.background.text, "自己的背景");
        assert.equal(results[1].data.chapters.length, 3);
        return reply([
          call(
            "create_analysis_report",
            {
              kind: "Character Analysis",
              title: "测试分析",
              content: "依据实际用户资料的测试报告",
              evidenceIds: [results[0].evidenceId],
            },
            3,
          ),
          call(
            "create_modification_proposal",
            {
              title: "测试剧情节点",
              reason: "供用户确认的测试方案",
              operation: "createPlotPoint",
              payload: JSON.stringify({
                chapterId: f.chapters[2].id,
                title: "分歧",
                content: "先发生冲突，暂不和解。",
              }),
              evidenceIds: results.map((r) => r.evidenceId),
            },
            4,
          ),
        ]);
      }
      return {
        output: [],
        text: "测试传输替身的最终回复，不是真实模型调用。",
        usage: { input: 5, output: 3 },
      };
    },
  };
  const runId = await runAgent(
    f.store,
    f.scope,
    f.conversation.id,
    "规划第三章",
    provider,
  );
  const s = await f.store.read();
  return { runId, proposal: s.proposals[0], provider };
}
test("real tool loop creates artifacts and Pending proposal but no formal writes", async (t) => {
  const f = await setup(t);
  const before = await f.store.read();
  const { proposal, runId } = await createPending(f);
  const s = await f.store.read();
  assert.equal(s.runs.find((r) => r.id === runId).tools.length, 4);
  assert.ok(s.runs[0].tools.every((t) => t.status === "Completed"));
  assert.equal(s.artifacts.length, 2);
  assert.equal(s.plotPoints.length, 0);
  assert.equal(proposal.status, "Pending");
  assert.deepEqual(s.profiles, before.profiles);
  assert.deepEqual(s.chapters, before.chapters);
  assert.equal(s.messages.length, 2);
});
test("preview does not write; confirmation saves one plotpoint and repeat is idempotent after restart", async (t) => {
  const f = await setup(t);
  const { proposal } = await createPending(f);
  await assert.rejects(() =>
    proposalAction(f.store, f.scope, proposal.id, "confirm", 1, "fake"),
  );
  const preview = await proposalAction(
    f.store,
    f.scope,
    proposal.id,
    "preview",
    1,
  );
  assert.equal((await f.store.read()).plotPoints.length, 0);
  await proposalAction(
    f.store,
    f.scope,
    proposal.id,
    "confirm",
    1,
    preview.token,
  );
  const reopened = new ProductStore("c".repeat(64), f.root);
  await proposalAction(
    reopened,
    f.scope,
    proposal.id,
    "confirm",
    1,
    preview.token,
  );
  const s = await reopened.read();
  assert.equal(s.plotPoints.length, 1);
  assert.equal(s.decisions.length, 1);
  assert.equal(s.chapters[2].body, "用户正文3");
});
test("editing invalidates preview and rejecting prevents execution", async (t) => {
  const f = await setup(t);
  const { proposal } = await createPending(f);
  const preview = await proposalAction(
    f.store,
    f.scope,
    proposal.id,
    "preview",
    1,
  );
  await proposalAction(f.store, f.scope, proposal.id, "edit", 1, undefined, {
    title: "修改后",
    data: {
      chapterId: f.chapters[2].id,
      title: "分歧",
      content: "更激烈的分歧",
    },
  });
  await assert.rejects(() =>
    proposalAction(f.store, f.scope, proposal.id, "confirm", 1, preview.token),
  );
  await assert.rejects(() =>
    proposalAction(f.store, f.scope, proposal.id, "confirm", 2, preview.token),
  );
  await proposalAction(f.store, f.scope, proposal.id, "reject", 2);
  await assert.rejects(() =>
    proposalAction(f.store, f.scope, proposal.id, "preview", 2),
  );
  assert.equal((await f.store.read()).plotPoints.length, 0);
});
test("stale context, cross Universe and cross session proposal execution are rejected", async (t) => {
  const f = await setup(t);
  const { proposal } = await createPending(f);
  const other = await act(f.store, "createUniverse", {
    projectId: f.scope.projectId,
    name: "other",
    kind: "AU",
    premise: "",
    exclusions: "",
  });
  await assert.rejects(() =>
    proposalAction(
      f.store,
      { ...f.scope, universeId: other.id },
      proposal.id,
      "preview",
      1,
    ),
  );
  await assert.rejects(() =>
    proposalAction(
      new ProductStore("d".repeat(64), f.root),
      f.scope,
      proposal.id,
      "preview",
      1,
    ),
  );
  const profile = (await f.store.read()).profiles[0];
  await act(f.store, "updateProfile", {
    ...f.scope,
    characterId: f.character.id,
    version: profile.version,
    name: "自建角色",
    background: "变动",
    personality: "谨慎",
    speech: "直接",
  });
  await assert.rejects(
    () => proposalAction(f.store, f.scope, proposal.id, "preview", 1),
    /已变化/,
  );
});
test("multi-turn history is local and scoped, provider failure is recorded", async (t) => {
  const f = await setup(t);
  await createPending(f);
  let received = false;
  await runAgent(f.store, f.scope, f.conversation.id, "继续上次方案", {
    async respond(request) {
      assert.ok(request.input.some((i) => i.role === "assistant"));
      assert.match(request.instructions, /测试剧情节点/);
      received = true;
      return { output: [], text: "测试第二轮", usage: { input: 1, output: 1 } };
    },
  });
  assert.equal(received, true);
  await assert.rejects(() =>
    runAgent(f.store, f.scope, f.conversation.id, "再试一次", {
      async respond() {
        throw new Error("test transport failure");
      },
    }),
  );
  const s = await f.store.read();
  assert.equal(s.runs.at(-1).status, "Failed");
  const other = await act(f.store, "createUniverse", {
    projectId: f.scope.projectId,
    name: "隔离",
    kind: "AU",
    premise: "",
    exclusions: "",
  });
  assert.equal(
    (await conversationState(f.store, { ...f.scope, universeId: other.id }))
      .messages.length,
    0,
  );
  await assert.rejects(() =>
    runAgent(
      f.store,
      { ...f.scope, universeId: other.id },
      f.conversation.id,
      "越界",
      {
        async respond() {
          throw new Error("must not run");
        },
      },
    ),
  );
});
test("registry has no apply tool and invalid evidence cannot create reports or proposals", async (t) => {
  const f = await setup(t);
  const { runId } = await createPending(f);
  const run = (await f.store.read()).runs.find((r) => r.id === runId);
  assert.ok(!modelTools().some((t) => t.name.includes("apply")));
  await assert.rejects(() =>
    executeTool(f.store, run, {
      name: "apply_confirmed_proposal",
      arguments: "{}",
    }),
  );
  await assert.rejects(() =>
    executeTool(f.store, run, {
      name: "get_character_profile",
      arguments: JSON.stringify({
        characterId: f.character.id,
        projectId: "other",
      }),
    }),
  );
  await assert.rejects(() =>
    executeTool(f.store, run, {
      name: "create_analysis_report",
      arguments: JSON.stringify({
        kind: "Character Analysis",
        title: "bad",
        content: "bad",
        evidenceIds: ["invented"],
      }),
    }),
  );
});
test("missing API key or model never produces a success", () => {
  const key = process.env.OPENAI_API_KEY,
    model = process.env.OPENAI_MODEL;
  try {
    delete process.env.OPENAI_API_KEY;
    assert.throws(() => createOpenAIProvider(), /OPENAI_API_KEY/);
    process.env.OPENAI_API_KEY = "test-not-real";
    delete process.env.OPENAI_MODEL;
    assert.throws(() => createOpenAIProvider(), /OPENAI_MODEL/);
  } finally {
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
    if (model === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = model;
  }
});
test("model transport receives strict tool schemas with no hidden scope fields", () => {
  for (const tool of modelTools()) {
    assert.equal(tool.strict, true);
    assert.equal(tool.parameters.additionalProperties, false);
    assert.deepEqual(
      Object.keys(tool.parameters.properties).sort(),
      [...tool.parameters.required].sort(),
    );
    assert.equal("projectId" in tool.parameters.properties, false);
  }
});

test("source tools require confirmed applicable sources and return true section references", async (t) => {
  const f = await setup(t);
  const { runId } = await createPending(f);
  const source = await uploadSource(
    f.store,
    f.scope.projectId,
    {
      title: "自编文本",
      author: "测试",
      sourceType: "小说",
      language: "zh",
      description: "",
    },
    new TextEncoder().encode("第一章\n角色在图书馆工作。"),
    "test.txt",
    "txt",
  );
  await f.store.transaction((s) => {
    const r = s.runs.find((r) => r.id === runId);
    r.status = "Running";
    r.fingerprint = contextFingerprint(s, f.scope);
  });
  let run = (await f.store.read()).runs.find((r) => r.id === runId);
  await assert.rejects(
    () =>
      executeTool(f.store, run, {
        name: "search_source",
        arguments: JSON.stringify({ sourceId: source.id, query: "图书馆" }),
      }),
    /未确认/,
  );
  await act(f.store, "confirmSource", {
    projectId: f.scope.projectId,
    sourceId: source.id,
    revision: source.revision,
  });
  await act(f.store, "linkSources", { ...f.scope, sourceIds: [source.id] });
  await f.store.transaction((s) => {
    s.runs.find((r) => r.id === runId).fingerprint = contextFingerprint(
      s,
      f.scope,
    );
  });
  run = (await f.store.read()).runs.find((r) => r.id === runId);
  const refs = await executeTool(f.store, run, {
    name: "search_source",
    arguments: JSON.stringify({ sourceId: source.id, query: "图书馆" }),
  });
  assert.equal(refs[0].sectionTitle, "第一章");
  assert.equal(refs[0].pageNumber, undefined);
  const section = await executeTool(f.store, run, {
    name: "get_source_section",
    arguments: JSON.stringify({
      sourceId: source.id,
      sectionId: refs[0].sectionId,
    }),
  });
  assert.match(section.text, /图书馆/);
  await assert.rejects(
    () =>
      executeTool(f.store, run, {
        name: "create_analysis_report",
        arguments: JSON.stringify({
          kind: "Consistency Report",
          title: "不合法依据",
          content: "测试",
          evidenceIds: ["forged"],
        }),
      }),
    /证据/,
  );
});
