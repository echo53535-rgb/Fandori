import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { ProductStore } from "../../lib/data/product-store.ts";
import { runAgent } from "../../lib/agent/orchestrator.ts";
const base = "http://127.0.0.1:3000";
let cookie = "",
  token = "";
async function request(path, options = {}) {
  const r = await fetch(base + path, {
    ...options,
    headers: {
      Origin: base,
      ...(cookie ? { Cookie: cookie } : {}),
      ...options.headers,
    },
  });
  if (!cookie && r.headers.get("set-cookie")) {
    cookie = r.headers.get("set-cookie").split(";")[0];
    token = cookie.split("=")[1];
  }
  return { status: r.status, data: await r.json() };
}
async function post(path, body) {
  const res = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res;
}
async function action(op, data) {
  const res = await post("/api/workspace", { op, data });
  assert.equal(res.status, 200);
  return res.data;
}
try {
  await request("/api/workspace");
  const p = await action("createProject", {
    name: "API测试自建项目",
    type: "Original Fiction",
  });
  const u = await action("createUniverse", {
    projectId: p.id,
    name: "自建",
    kind: "General",
    premise: "",
    exclusions: "",
  });
  const scope = { projectId: p.id, universeId: u.id };
  const c = await action("createCharacter", {
    ...scope,
    name: "自建角色",
    background: "已知背景",
    personality: "",
    speech: "",
  });
  const conversation = (await post("/api/agent", { op: "create", scope })).data;
  const config = await request(
    "/api/agent?" + new URLSearchParams({ project: p.id, universe: u.id }),
  );
  assert.equal(config.status, 200);
  assert.equal(config.data.conversations.length, 1);
  if (!config.data.configuration.configured) {
    const noKey = await post("/api/agent", {
      op: "send",
      scope,
      conversationId: conversation.id,
      text: "查询当前角色",
      consent: true,
    });
    assert.equal(noKey.status, 400);
    assert.match(noKey.data.error, /OPENAI_|GEMINI_|ARK_|安心体验/);
    assert.equal(
      (
        await request(
          "/api/agent?" +
            new URLSearchParams({ project: p.id, universe: u.id }),
        )
      ).data.runs.length,
      0,
    );
  }
  const store = new ProductStore(token);
  let step = 0;
  // Transport test double is used only in this test process, never in the API.
  await runAgent(store, scope, conversation.id, "测试提案", {
    async respond(req) {
      step++;
      if (step === 1)
        return {
          output: [
            {
              type: "function_call",
              name: "get_character_profile",
              arguments: JSON.stringify({ characterId: c.id }),
              id: "fc1",
              call_id: "c1",
              status: "completed",
            },
          ],
          text: "",
          usage: { input: 1, output: 1 },
        };
      if (step === 2) {
        const evidence = JSON.parse(
          req.input.find((i) => i.type === "function_call_output").output,
        ).evidenceId;
        return {
          output: [
            {
              type: "function_call",
              name: "create_modification_proposal",
              arguments: JSON.stringify({
                title: "编辑背景",
                reason: "测试确认API",
                operation: "updateProfile",
                payload: JSON.stringify({
                  characterId: c.id,
                  version: 1,
                  name: "自建角色",
                  background: "修改后的背景",
                  personality: "",
                  speech: "",
                }),
                evidenceIds: [evidence],
              }),
              id: "fc2",
              call_id: "c2",
              status: "completed",
            },
          ],
          text: "",
          usage: { input: 1, output: 1 },
        };
      }
      return {
        output: [],
        text: "仅测试传输，非真实模型",
        usage: { input: 1, output: 1 },
      };
    },
  });
  let state = (
    await request(
      "/api/agent?" + new URLSearchParams({ project: p.id, universe: u.id }),
    )
  ).data;
  const proposal = state.proposals[0];
  assert.equal(state.artifacts.length, 1);
  assert.equal("previewHash" in proposal, false);
  assert.equal(
    (await store.read()).profiles[0].overrides.background.text,
    "已知背景",
  );
  assert.equal(
    (
      await post("/api/agent", {
        op: "confirm",
        scope,
        proposalId: proposal.id,
        revision: 1,
        token: "bad",
      })
    ).status,
    400,
  );
  const preview = await post("/api/agent", {
    op: "preview",
    scope,
    proposalId: proposal.id,
    revision: 1,
  });
  assert.equal(preview.status, 200);
  const applied = await post("/api/agent", {
    op: "confirm",
    scope,
    proposalId: proposal.id,
    revision: 1,
    token: preview.data.token,
  });
  assert.equal(applied.status, 200);
  assert.equal(
    (await store.read()).profiles[0].overrides.background.text,
    "修改后的背景",
  );
  assert.equal(
    (
      await post("/api/agent", {
        op: "confirm",
        scope,
        proposalId: proposal.id,
        revision: 1,
        token: preview.data.token,
      })
    ).data.alreadyApplied,
    true,
  );
  const unauth = await fetch(
    base +
      "/api/agent?" +
      new URLSearchParams({ project: p.id, universe: u.id }),
  );
  assert.equal(unauth.status, 404);
  console.log(
    "PASS HTTP: conversation creation/persistence; missing-key failure without fake run; actual tool records and Canvas/Proposal; confirmation API rejects no-preview then persists profile change; idempotence; cross-session denial. Model transport was a TEST DOUBLE, not real OpenAI.",
  );
} finally {
  if (token) {
    const file = join(
      resolve(".data/product"),
      createHash("sha256").update(token).digest("hex") + ".json",
    );
    const s = JSON.parse(await readFile(file, "utf8"));
    assert.ok(s.projects.every((p) => p.name === "API测试自建项目"));
    await unlink(file);
  }
}
