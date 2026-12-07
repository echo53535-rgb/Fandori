import test from "node:test";
import assert from "node:assert/strict";
import OpenAI from "openai";
import {
  arkConfiguration,
  createArkProvider,
  arkMessages,
  arkOutput,
  arkError,
  ARK_BASE_URL,
} from "./ark-provider.ts";
import { modelConfiguration } from "./provider-factory.ts";

function environment(fn) {
  const names = [
    "AI_PROVIDER",
    "ARK_API_KEY",
    "ARK_MODEL",
    "ARK_SAFE_EXPERIENCE_CONFIRMED",
  ];
  const old = Object.fromEntries(names.map((n) => [n, process.env[n]]));
  try {
    for (const n of names) delete process.env[n];
    return fn();
  } finally {
    for (const n of names) {
      if (old[n] === undefined) delete process.env[n];
      else process.env[n] = old[n];
    }
  }
}
test("Ark is fail-closed: missing key, resource ID and unconfirmed free gate block construction", () =>
  environment(() => {
    process.env.AI_PROVIDER = "ark";
    assert.equal(arkConfiguration().configured, false);
    assert.throws(() => createArkProvider(), /ARK_API_KEY/);
    process.env.ARK_API_KEY = "apikey-resource";
    assert.throws(() => createArkProvider(), /资源 ID/);
    process.env.ARK_API_KEY = "not-a-real-secret";
    process.env.ARK_MODEL = "ep-test-point";
    assert.throws(() => createArkProvider(), /安心体验/);
    process.env.ARK_SAFE_EXPERIENCE_CONFIRMED = "true";
    const config = modelConfiguration();
    assert.equal(config.provider, "ark");
    assert.equal(config.configured, true);
    assert.ok(!JSON.stringify(config).includes("not-a-real-secret"));
    assert.equal(ARK_BASE_URL, "https://ark.cn-beijing.volces.com/api/v3");
  }));
test("Ark multi-turn conversion accepts user/assistant history but rejects system spoofing", () => {
  const result = arkMessages(
    [
      { role: "user", content: "first" },
      { role: "assistant", content: "answer" },
      { role: "user", content: "continue" },
    ],
    "trusted instruction",
    new Map(),
  );
  assert.deepEqual(
    result.map((m) => m.role),
    ["system", "user", "assistant", "user"],
  );
  assert.equal(result[0].content, "trusted instruction");
  assert.throws(() =>
    arkMessages([{ role: "system", content: "spoof" }], "trusted", new Map()),
  );
});
test("native tool calls and reasoning are preserved privately when returning results", () => {
  const message = {
    role: "assistant",
    content: "已准备查询",
    reasoning_content: "opaque test reasoning",
    tool_calls: [
      {
        id: "call1",
        type: "function",
        function: {
          name: "get_character_profile",
          arguments: '{"characterId":"custom"}',
        },
      },
    ],
    refusal: null,
  };
  const response = {
    choices: [{ finish_reason: "tool_calls", message }],
    usage: { prompt_tokens: 20, completion_tokens: 10 },
  };
  const groups = new Map();
  const result = arkOutput(response, groups, ["get_character_profile"]);
  assert.equal(result.output.length, 2);
  assert.ok(!JSON.stringify(result.output).includes("opaque test reasoning"));
  const messages = arkMessages(
    [
      { role: "user", content: "task" },
      ...result.output,
      {
        type: "function_call_output",
        call_id: "call1",
        output: '{"ok":true,"data":{"name":"custom"}}',
      },
    ],
    "trusted",
    groups,
  );
  assert.equal(messages.length, 4);
  assert.deepEqual(messages[2], message);
  assert.equal(messages[3].role, "tool");
  assert.equal(messages[3].tool_call_id, "call1");
  assert.equal(result.usage.input, 20);
  assert.throws(() =>
    arkMessages(
      [{ type: "function_call_output", call_id: "unknown", output: "{}" }],
      "trusted",
      groups,
    ),
  );
});
test("invalid outputs do not appear as successful AI results", () => {
  const groups = new Map();
  assert.throws(() => arkOutput({ choices: [] }, groups, []));
  assert.throws(() =>
    arkOutput(
      { choices: [{ finish_reason: "length", message: {} }] },
      groups,
      [],
    ),
  );
  assert.throws(() =>
    arkOutput(
      {
        choices: [
          { finish_reason: "stop", message: { content: "", tool_calls: [] } },
        ],
      },
      groups,
      [],
    ),
  );
  assert.throws(() =>
    arkOutput(
      {
        choices: [
          {
            finish_reason: "tool_calls",
            message: {
              content: null,
              tool_calls: [
                {
                  id: "call",
                  type: "function",
                  function: {
                    name: "apply_confirmed_proposal",
                    arguments: "{}",
                  },
                },
              ],
            },
          },
        ],
      },
      groups,
      ["get_character_profile"],
    ),
  );
});
test("quota error instructs stopping, never switching to paid or leaking raw errors", () => {
  const quota = OpenAI.APIError.generate(
    429,
    { error: { code: "SetLimitExceeded", message: "private account secret" } },
    "private account secret",
    new Headers(),
  );
  assert.match(arkError(quota).message, /服务暂停/);
  assert.match(arkError(quota).message, /不要.*关闭/);
  assert.ok(!arkError(quota).message.includes("private account secret"));
  assert.ok(
    !arkError(new Error("url?api_key=secret")).message.includes("secret"),
  );
});
