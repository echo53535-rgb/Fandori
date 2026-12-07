import "server-only";
import OpenAI from "openai";
import { randomUUID } from "node:crypto";
import type {
  ChatCompletion,
  ChatCompletionMessage,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import type { ResponseInput } from "openai/resources/responses/responses";
import type { ModelOutput, ModelProvider } from "../contracts.ts";

export const ARK_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3";
export const ARK_FREE_ONLY_NOTICE =
  "只使用免费额度：请在火山方舟开通管理中确认账号及当前模型已开启安心体验模式。应用无法查询平台计费状态；未确认时禁止调用。不会启用付费插件、自动重试或模型回退。";
export function arkConfiguration() {
  const key = process.env.ARK_API_KEY?.trim(),
    model = process.env.ARK_MODEL?.trim() ?? null;
  let error: string | undefined;
  if (!key)
    error =
      "缺少 ARK_API_KEY。请在当前项目的 .env.local 保存实际密钥值，不是 apikey- 资源 ID。";
  else if (key.startsWith("apikey-"))
    error = "ARK_API_KEY 填的是资源 ID，请改为实际密钥值；不要发到聊天。";
  else if (!model || !/^ep-[a-zA-Z0-9-]+$/.test(model))
    error = "缺少有效 ARK_MODEL，请填写推理接入点 ID（ep- 开头）。";
  else if (process.env.ARK_SAFE_EXPERIENCE_CONFIRMED !== "true")
    error =
      "为避免扣费，豆包调用已关闭。请先确认火山方舟安心体验模式已开启，再设置 ARK_SAFE_EXPERIENCE_CONFIRMED=true。";
  return {
    provider: "ark",
    label: "豆包 / 火山方舟",
    configured: !error,
    credentialsPresent: !!key && !key.startsWith("apikey-") && !!model,
    error,
    model,
    privacyNotice:
      "本次相关对话及资料将发送至火山方舟。" + ARK_FREE_ONLY_NOTICE,
  };
}
/** Map the existing transport to documented Chat Completions. Native assistant
 * messages (including reasoning_content) remain in this request-local provider,
 * preserving tool context without exposing internal reasoning in the UI.
 */
export function arkMessages(
  input: ResponseInput,
  instructions: string,
  groups: Map<string, ChatCompletionMessage>,
): ChatCompletionMessageParam[] {
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: instructions },
  ];
  const seen = new Set<ChatCompletionMessage>();
  const callIds = new Set<string>();
  for (const item of input) {
    if ("id" in item && item.id && groups.has(item.id)) {
      const original = groups.get(item.id)!;
      if (!seen.has(original)) {
        seen.add(original);
        messages.push(structuredClone(original));
        for (const call of original.tool_calls ?? []) callIds.add(call.id);
      }
      continue;
    }
    if (item.type === "function_call_output") {
      if (
        !item.call_id ||
        !callIds.has(item.call_id) ||
        typeof item.output !== "string"
      )
        throw new Error("方舟工具结果缺少对应调用，任务已停止。");
      messages.push({
        role: "tool",
        tool_call_id: item.call_id,
        content: item.output,
      });
      continue;
    }
    if ("role" in item && "content" in item) {
      if (item.role !== "user" && item.role !== "assistant")
        throw new Error("历史消息不能添加系统指令。");
      const text =
        typeof item.content === "string"
          ? item.content
          : item.content
              .map((part) => ("text" in part ? part.text : ""))
              .join("\n");
      messages.push({ role: item.role, content: text });
      continue;
    }
    throw new Error("不支持此模型上下文格式。");
  }
  return messages;
}
export function arkOutput(
  response: ChatCompletion,
  groups: Map<string, ChatCompletionMessage>,
  allowedTools: string[],
): {
  output: ModelOutput[];
  text: string;
  usage: { input: number; output: number };
} {
  const choice = response.choices?.[0];
  if (!choice || !["stop", "tool_calls"].includes(choice.finish_reason))
    throw new Error("方舟响应未完成、被过滤或输出达到上限。请缩小请求后重试。");
  const message = choice.message;
  if (message.refusal) throw new Error("模型拒绝了该请求，请调整任务内容。");
  const output: ModelOutput[] = [];
  for (const call of message.tool_calls ?? []) {
    if (call.type !== "function" || !allowedTools.includes(call.function.name))
      throw new Error("模型请求了未授权工具。");
    JSON.parse(call.function.arguments);
    const id = randomUUID();
    groups.set(id, message);
    output.push({
      id,
      type: "function_call",
      call_id: call.id,
      name: call.function.name,
      arguments: call.function.arguments,
      status: "completed",
    });
  }
  const text = message.content ?? "";
  if (text) {
    const id = randomUUID();
    groups.set(id, message);
    output.push({
      id,
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text, annotations: [], logprobs: [] }],
    });
  }
  if (!output.length) throw new Error("方舟没有返回有效文本或工具调用。");
  return {
    output,
    text,
    usage: {
      input: response.usage?.prompt_tokens ?? 0,
      output: response.usage?.completion_tokens ?? 0,
    },
  };
}
export function arkError(error: unknown): Error {
  if (error instanceof OpenAI.APIError) {
    const code = error.code;
    if (error.status === 429 && code === "SetLimitExceeded")
      return new Error(
        "豆包安心体验免费额度已达到上限，服务暂停。保持安心体验模式开启，不要为继续调用而关闭它。",
      );
    if (error.status === 429)
      return new Error(
        "方舟限流或额度限制，已停止本次任务；不会自动重试、启用付费或切换模型。",
      );
    if ([401, 403].includes(error.status ?? 0))
      return new Error(
        "方舟鉴权失败或无权限。请检查实际 ARK_API_KEY 与接入点授权。",
      );
    if ([400, 404].includes(error.status ?? 0))
      return new Error(
        "方舟接入点或请求不受支持（HTTP " +
          error.status +
          "）。请核对 ARK_MODEL 和该模型的 Tool Calling 支持。",
      );
    return new Error(
      "方舟请求失败（HTTP " + (error.status ?? "网络") + "），任务停止。",
    );
  }
  if (
    error instanceof Error &&
    /abort|timeout/i.test(error.name + error.message)
  )
    return new Error(
      "方舟请求超时或取消，不自动重试。已发送的请求仍可能消耗额度。",
    );
  return new Error(
    "方舟响应无效或网络请求失败。已停止任务，原始错误不输出，以免包含密钥。",
  );
}
export function createArkProvider(): ModelProvider {
  const config = arkConfiguration();
  if (config.error) throw new Error(config.error);
  const client = new OpenAI({
    apiKey: process.env.ARK_API_KEY!.trim(),
    baseURL: ARK_BASE_URL,
    timeout: 45000,
    maxRetries: 0,
  });
  const groups = new Map<string, ChatCompletionMessage>();
  return {
    async respond({ instructions, input, tools, signal }) {
      // Recheck the explicit safety gate for every model request in a tool loop.
      const current = arkConfiguration();
      if (current.error) throw new Error(current.error);
      try {
        const result = await client.chat.completions.create(
          {
            model: config.model!,
            messages: arkMessages(input, instructions, groups),
            tools: tools.map((tool) => ({
              type: "function" as const,
              function: {
                name: tool.name,
                description: tool.description ?? undefined,
                parameters: tool.parameters ?? {},
              },
            })),
            tool_choice: "auto",
            parallel_tool_calls: false,
            max_completion_tokens: 4000,
            stream: false,
          },
          { signal },
        );
        return arkOutput(
          result,
          groups,
          tools.map((tool) => tool.name),
        );
      } catch (error) {
        throw arkError(error);
      }
    },
  };
}
