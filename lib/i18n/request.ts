import {getRequestConfig} from "next-intl/server";
import {defaultLocale} from "./config";

// Stage 1 has a fixed UI locale. Language switching will be added separately.
const messageLoaders = {
  en: () => import("@/messages/en.json"),
  "zh-CN": () => import("@/messages/zh-CN.json"),
  ja: () => import("@/messages/ja.json")
};

export default getRequestConfig(async () => ({
  locale: defaultLocale,
  messages: (await messageLoaders[defaultLocale]()).default
}));
