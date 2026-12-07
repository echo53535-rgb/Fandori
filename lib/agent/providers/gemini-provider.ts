import "server-only";
import {
  GoogleGenAI,
  ApiError,
  FunctionCallingConfigMode,
  type Content,
  type Part,
} from "@google/genai";
import { randomUUID } from "node:crypto";
import type { ModelProvider, ModelOutput } from "../contracts.ts";
import type { ResponseInput } from "openai/resources/responses/responses";

// Only fixed model IDs with a documented free tier. No paid fallback/auto alias.
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const FREE_TIER_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-4-hydrogen",
  "gemini-2.5-flash-lite",
] as const;
export function geminiModel() {
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  if (!FREE_TIER_GEMINI_MODELS.some((id) => id === model))
    throw new Error(
      "GEMINI_MODEL 不在已核查免费层名单中，已停止调用；不会回退到付费模型。",
    );
  return model;
}
/** Existing Core uses a Responses-shaped transport contract. Map only the
 * transport here; native thought signatures stay private in this Provider instance.
 */
export function geminiContents(
  input: ResponseInput,
  groups: Map<string, Content>,
  calls: Map<string, Part>,
): Content[] {
  const contents: Content[] = [];
  const seen = new Set<Content>();
  const append = (role: string, part: Part) => {
    const last = contents.at(-1);
    if (last?.role === role) last.parts!.push(part);
    else contents.push({ role, parts: [part] });
  };
  for (const item of input) {
    if ("id" in item && item.id && groups.has(item.id)) {
      const group = groups.get(item.id)!;
      if (!seen.has(group)) {
        seen.add(group);
        contents.push(structuredClone(group));
      }
      continue;
    }
    if (item.type === "function_call_output") {
      const part = calls.get(item.call_id ?? "");
      if (!part?.functionCall?.name)
        throw new Error("Gemini 工具结果缺少对应调用，任务已停止。");
      if (typeof item.output !== "string")
        throw new Error("只支持文本工具结果。");
      const response = JSON.parse(item.output);
      append("user", {
        functionResponse: {
          id: part.functionCall.id,
          name: part.functionCall.name,
          response,
        },
      });
      continue;
    }
    if ("role" in item && "content" in item) {
      if (item.role !== "user" && item.role !== "assistant")
        throw new Error("不接受来自历史内容的系统指令。");
      const text =
        typeof item.content === "string"
          ? item.content
          : item.content.map((p) => ("text" in p ? p.text : "")).join("\n");
      append(item.role === "assistant" ? "model" : "user", { text });
      continue;
    }
    throw new Error("模型上下文包含不支持的传输类型。");
  }
  return contents;
}
export function geminiError(error: unknown): Error {
  if (error instanceof ApiError) {
    if (/User location is not supported/i.test(error.message))
      return new Error(
        "Google 拒绝此次 Gemini API 请求：当前访问位置不受支持。请查看 Google 支持地区；不会通过代理绕过限制，也不会改用付费模型。",
      );
    if ([400, 401, 403].includes(error.status))
      return new Error(
        "Gemini 密钥、项目权限或请求配置无效（HTTP " +
          error.status +
          "）。请检查 AI Studio 密钥所属项目、API 限制及支持地区。密钥不会写入日志。",
      );
    if (error.status === 429)
      return new Error(
        "Gemini 免费额度暂不可用或已限流（HTTP 429）。请稍后重试；不会切换到付费模型。",
      );
    if (error.status === 404)
      return new Error(
        "当前 Gemini 模型不可用或账户无访问权限（HTTP 404）。不会自动选择其他模型。",
      );
    return new Error(
      "Gemini 请求失败（HTTP " + error.status + "）。请检查服务状态或网络。",
    );
  }
  if (
    error instanceof Error &&
    /abort|timeout/i.test(error.name + error.message)
  )
    return new Error(
      "Gemini 请求超时或已取消，请稍后重试。不会自动重试或修改正式资料。",
    );
  return new Error(
    "Gemini 请求未完成，请检查网络或模型配置。原始错误不输出，以免包含密钥。",
  );
}
export function createGeminiProvider(): ModelProvider {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key)
    throw new Error("缺少 GEMINI_API_KEY。请保存到 .env.local 后重启服务。");
  const model = geminiModel();
  const client = new GoogleGenAI({
    apiKey: key,
    httpOptions: { timeout: 45000, retryOptions: { attempts: 1 } },
  });
  const groups = new Map<string, Content>();
  const calls = new Map<string, Part>();
  return {
    async respond({ instructions, input, tools, signal }) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: geminiContents(input, groups, calls),
          config: {
            systemInstruction: instructions,
            abortSignal: signal,
            maxOutputTokens: 4000,
            tools: [
              {
                functionDeclarations: tools.map((t) => ({
                  name: t.name,
                  description: t.description ?? undefined,
                  parametersJsonSchema: t.parameters ?? {},
                })),
              },
            ],
            toolConfig: {
              functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO },
            },
          },
        });
        const candidate = response.candidates?.[0];
        if (!candidate?.content?.parts?.length)
          throw new Error("模型返回空响应或被安全策略阻止。");
        if (
          candidate.finishReason &&
          !["STOP"].includes(candidate.finishReason)
        )
          throw new Error("模型响应未完成：" + candidate.finishReason);
        const content = candidate.content;
        const output: ModelOutput[] = [];
        let text = "";
        for (const part of content.parts!) {
          if (part.functionCall) {
            const f = part.functionCall;
            if (!f.name || !tools.some((t) => t.name === f.name))
              throw new Error("模型请求未授权的工具。");
            const callId = f.id || randomUUID();
            const id = randomUUID();
            calls.set(callId, part);
            output.push({
              type: "function_call",
              id,
              call_id: callId,
              name: f.name,
              arguments: JSON.stringify(f.args ?? {}),
              status: "completed",
            });
            groups.set(id, content);
          } else if (part.text && !part.thought) {
            text += part.text;
          } else if (!part.thought && !part.thoughtSignature)
            throw new Error("模型返回不支持的非文本内容。");
        }
        if (text) {
          const id = randomUUID();
          output.push({
            type: "message",
            id,
            role: "assistant",
            status: "completed",
            content: [
              { type: "output_text", text, annotations: [], logprobs: [] },
            ],
          });
          groups.set(id, content);
        }
        if (!output.length) throw new Error("没有可用的文本或工具调用。");
        return {
          output,
          text,
          usage: {
            input: response.usageMetadata?.promptTokenCount ?? 0,
            output:
              (response.usageMetadata?.candidatesTokenCount ?? 0) +
              (response.usageMetadata?.thoughtsTokenCount ?? 0),
          },
        };
      } catch (error) {
        throw geminiError(error);
      }
    },
  };
}
