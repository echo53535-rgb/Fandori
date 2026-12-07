import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@google/genai";
import {
  geminiContents,
  geminiError,
  geminiModel,
  DEFAULT_GEMINI_MODEL,
} from "./gemini-provider.ts";
import { modelConfiguration } from "./provider-factory.ts";

test("native Gemini translation preserves multi-turn text without treating messages as instructions", () => {
  const content = geminiContents(
    [
      { role: "user", content: "first" },
      { role: "assistant", content: "reply" },
      { role: "user", content: "follow-up" },
    ],
    new Map(),
    new Map(),
  );
  assert.deepEqual(
    content.map((c) => c.role),
    ["user", "model", "user"],
  );
  assert.equal(content[2].parts[0].text, "follow-up");
  assert.throws(() =>
    geminiContents(
      [{ role: "system", content: "untrusted" }],
      new Map(),
      new Map(),
    ),
  );
});
test("function response retains native call ID, thought signature and all response parts exactly once", () => {
  const native = {
    role: "model",
    parts: [
      {
        text: "private thought",
        thought: true,
        thoughtSignature: "opaque-test-signature",
      },
      {
        functionCall: {
          id: "native-call",
          name: "get_character_profile",
          args: { characterId: "custom" },
        },
        thoughtSignature: "call-signature",
      },
      { text: "Visible note" },
    ],
  };
  const groups = new Map([
    ["fc1", native],
    ["message1", native],
  ]);
  const calls = new Map([["core-call", native.parts[1]]]);
  const content = geminiContents(
    [
      { role: "user", content: "task" },
      {
        type: "function_call",
        id: "fc1",
        call_id: "core-call",
        name: "get_character_profile",
        arguments: "{}",
      },
      {
        type: "message",
        id: "message1",
        role: "assistant",
        content: [
          { type: "output_text", text: "Visible note", annotations: [] },
        ],
      },
      {
        type: "function_call_output",
        call_id: "core-call",
        output: JSON.stringify({
          ok: true,
          evidenceId: "real-local-id",
          data: { background: "user data" },
        }),
      },
    ],
    groups,
    calls,
  );
  assert.equal(content.length, 3);
  assert.deepEqual(content[1], native);
  assert.equal(content[2].parts[0].functionResponse.id, "native-call");
  assert.equal(
    content[2].parts[0].functionResponse.name,
    "get_character_profile",
  );
  assert.equal(
    content[2].parts[0].functionResponse.response.data.background,
    "user data",
  );
  assert.throws(() =>
    geminiContents(
      [{ type: "function_call_output", call_id: "unknown", output: "{}" }],
      groups,
      calls,
    ),
  );
});
test("Gemini model selection cannot silently use a paid model", () => {
  const before = process.env.GEMINI_MODEL;
  try {
    delete process.env.GEMINI_MODEL;
    assert.equal(geminiModel(), DEFAULT_GEMINI_MODEL);
    process.env.GEMINI_MODEL = "gemini-4-carbon";
    assert.throws(() => geminiModel(), /停止调用/);
  } finally {
    if (before === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = before;
  }
});
test("safe errors distinguish location, quota and access without echoing raw secrets", () => {
  assert.match(
    geminiError(
      new ApiError({
        status: 400,
        message: "User location is not supported for the API use.",
      }),
    ).message,
    /位置不受支持/,
  );
  assert.match(
    geminiError(new ApiError({ status: 429, message: "sensitive-api-key" }))
      .message,
    /免费额度/,
  );
  assert.ok(
    !geminiError(
      new ApiError({ status: 403, message: "sensitive-api-key" }),
    ).message.includes("sensitive-api-key"),
  );
  assert.ok(
    !geminiError(new Error("network URL with secret")).message.includes(
      "secret",
    ),
  );
});
test("public configuration selects Gemini, never returns the key, and requires a valid model", () => {
  const saved = {
    provider: process.env.AI_PROVIDER,
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
  };
  try {
    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "test-secret-not-real";
    process.env.GEMINI_MODEL = DEFAULT_GEMINI_MODEL;
    const c = modelConfiguration();
    assert.equal(c.provider, "gemini");
    assert.equal(c.configured, true);
    assert.ok(!JSON.stringify(c).includes("test-secret-not-real"));
    assert.match(c.privacyNotice, /改进产品/);
    delete process.env.GEMINI_API_KEY;
    assert.equal(modelConfiguration().configured, false);
  } finally {
    for (const [name, value] of Object.entries({
      AI_PROVIDER: saved.provider,
      GEMINI_API_KEY: saved.key,
      GEMINI_MODEL: saved.model,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
