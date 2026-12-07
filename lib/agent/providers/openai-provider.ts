import "server-only";
import OpenAI from "openai";
import type { ModelProvider, ModelOutput } from "../contracts.ts";
export function modelConfiguration() {
  return {
    configured:
      !!process.env.OPENAI_API_KEY?.trim() &&
      !!process.env.OPENAI_MODEL?.trim(),
    model: process.env.OPENAI_MODEL?.trim() ?? null,
  };
}
export function createOpenAIProvider(): ModelProvider {
  const key = process.env.OPENAI_API_KEY?.trim(),
    model = process.env.OPENAI_MODEL?.trim();
  if (!key)
    throw new Error(
      "缺少 OPENAI_API_KEY。请在服务端 .env.local 中配置，重启后再发送。",
    );
  if (!model)
    throw new Error(
      "缺少 OPENAI_MODEL。请填写账户可用且支持 Responses Tool Calling 的模型名称。",
    );
  const client = new OpenAI({ apiKey: key, timeout: 45000, maxRetries: 0 });
  return {
    async respond({ instructions, input, tools, signal }) {
      try {
        const response = await client.responses.create(
          {
            model,
            instructions,
            input,
            tools,
            tool_choice: "auto",
            parallel_tool_calls: false,
            max_output_tokens: 4000,
            store: false,
            include: ["reasoning.encrypted_content"],
          },
          { signal },
        );
        if (response.status !== "completed")
          throw new Error("模型响应未完整完成，请缩小任务后重试。");
        if (!response.output.length) throw new Error("模型返回空响应。");
        if (
          response.output.some(
            (item) =>
              !["message", "reasoning", "function_call"].includes(item.type),
          )
        )
          throw new Error("模型返回未授权的工具类型。");
        return {
          output: response.output as ModelOutput[],
          text: response.output_text,
          usage: {
            input: response.usage?.input_tokens ?? 0,
            output: response.usage?.output_tokens ?? 0,
          },
        };
      } catch (error) {
        if (error instanceof OpenAI.APIError) {
          if (error.status === 401)
            throw new Error("OpenAI 密钥无效或无权限。请检查服务端配置。");
          if (error.status === 429)
            throw new Error("OpenAI 限流或额度不足。请检查 API 账单后重试。");
          if (error.status === 404)
            throw new Error(
              "模型不存在或账户没有访问权限，请检查 OPENAI_MODEL。",
            );
          throw new Error(
            "OpenAI 请求失败（HTTP " +
              (error.status ?? "网络") +
              "）。未保存正式资料。",
          );
        }
        if (
          error instanceof Error &&
          /abort|timeout/i.test(error.name + error.message)
        )
          throw new Error("模型请求超时或已取消。可重新发送；正式资料未修改。");
        throw error;
      }
    },
  };
}
