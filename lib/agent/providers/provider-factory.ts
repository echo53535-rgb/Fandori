import "server-only";
import {
  createOpenAIProvider,
  modelConfiguration as openAIConfiguration,
} from "./openai-provider.ts";
import { createArkProvider, arkConfiguration } from "./ark-provider.ts";
import { createGeminiProvider, geminiModel } from "./gemini-provider.ts";
export function modelConfiguration() {
  const provider =
    process.env.AI_PROVIDER?.trim() ||
    (process.env.GEMINI_API_KEY?.trim() ? "gemini" : "openai");
  if (provider === "ark") return arkConfiguration();
  if (provider === "gemini") {
    let model: string | null = null,
      error: string | undefined;
    try {
      model = geminiModel();
    } catch (e) {
      error = (e as Error).message;
    }
    return {
      provider,
      label: "Google Gemini",
      configured: !!process.env.GEMINI_API_KEY?.trim() && !error,
      model,
      error,
      privacyNotice:
        "Google 免费层可能使用输入和输出改进产品；仅建议使用非敏感资料。免费额度取决于项目、地区和服务政策，付费项目可能计费。",
    };
  }
  if (provider === "openai")
    return {
      ...openAIConfiguration(),
      provider,
      label: "OpenAI",
      privacyNotice:
        "相关对话和资料将发送给 OpenAI；API 账单独立于 ChatGPT 订阅。",
    };
  return {
    provider,
    label: provider,
    configured: false,
    model: null,
    error: "AI_PROVIDER 只支持 ark、gemini 或 openai。",
    privacyNotice: "",
  };
}
export function createModelProvider() {
  const config = modelConfiguration();
  if (config.error) throw new Error(config.error);
  if (config.provider === "ark") return createArkProvider();
  return config.provider === "gemini"
    ? createGeminiProvider()
    : createOpenAIProvider();
}
