import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import nextEnv from "@next/env";
import { ProductStore } from "../../lib/data/product-store.ts";
import { applyProductAction } from "../../lib/server/product-service.ts";
import { createConversation } from "../../lib/agent/conversations.ts";
import {
  createModelProvider,
  modelConfiguration,
} from "../../lib/agent/providers/provider-factory.ts";
import { runAgent } from "../../lib/agent/orchestrator.ts";
import { proposalAction } from "../../lib/agent/actions.ts";
nextEnv.loadEnvConfig(process.cwd());
if (!modelConfiguration().configured) {
  console.log(
    "NOT RUN: " +
      (modelConfiguration().error ?? "当前模型密钥或模型未配置") +
      " 没有调用真实模型，不能视为 Live E2E 通过。",
  );
  process.exit(2);
}
await mkdir(resolve("work/tests"), { recursive: true });
const root = await mkdtemp(resolve("work/tests/live-agent-"));
try {
  const store = new ProductStore("e".repeat(64), root);
  const action = (op, data) => applyProductAction(store, { op, data });
  const project = await action("createProject", {
    name: "真实模型验收用原创项目",
    type: "Original Fiction",
  });
  const universe = await action("createUniverse", {
    projectId: project.id,
    name: "当代城市",
    kind: "General",
    premise: "无超自然能力",
    exclusions: "",
  });
  const scope = { projectId: project.id, universeId: universe.id };
  await action("createCharacter", {
    ...scope,
    name: "林舟",
    background: "新入职调查员",
    personality: "谨慎，但重视公开事实",
    speech: "简短明确",
  });
  const story = await action("createStory", {
    ...scope,
    title: "待公开的报告",
  });
  for (let i = 1; i <= 3; i++)
    await action("createChapter", {
      ...scope,
      storyId: story.id,
      title: "第" + i + "章",
      body:
        i === 1
          ? "林舟发现报告遗漏。"
          : i === 2
            ? "林舟决定先询问负责人，尚未公开报告。"
            : "等待剧情规划，不要覆盖本文。",
    });
  const c = await createConversation(store, scope);
  const before = await store.read();
  await runAgent(
    store,
    scope,
    c.id,
    "请查询当前角色档案和前两章，在第三章提出两个不同的冲突方案，说明人物动机，并为每个方案创建待确认的 createPlotPoint 提案。不要修改正文。",
    createModelProvider(),
  );
  const state = await store.read();
  assert.ok(
    state.runs[0].tools.some(
      (t) => t.name === "get_character_profile" && t.status === "Completed",
    ),
  );
  assert.ok(
    state.runs[0].tools.some(
      (t) => t.name === "get_story_chapters" && t.status === "Completed",
    ),
  );
  assert.ok(state.proposals.length >= 2, "模型未完成两个待确认方案");
  assert.equal(state.plotPoints.length, 0);
  const p = state.proposals[0];
  const preview = await proposalAction(
    store,
    scope,
    p.id,
    "preview",
    p.revision,
  );
  await proposalAction(
    store,
    scope,
    p.id,
    "confirm",
    p.revision,
    preview.token,
  );
  const fresh = await new ProductStore("e".repeat(64), root).read();
  assert.equal(fresh.plotPoints.length, 1);
  assert.deepEqual(fresh.chapters, before.chapters);
  console.log(
    "PASS LIVE: 真实模型服务 → Fandori 工具 → 方案 → 用户确认事务 → 持久化。工具：" +
      state.runs[0].tools.map((t) => t.name).join(", "),
  );
} catch (error) {
  console.error(
    "LIVE TEST FAILED: " +
      (error instanceof Error ? error.message : "模型验证失败"),
  );
  process.exitCode = 1;
} finally {
  assert.ok(root.startsWith(resolve("work/tests")));
  await rm(root, { recursive: true, force: true });
}
