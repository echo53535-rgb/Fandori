import { unzipSync } from "fflate";
import { XMLParser, XMLValidator } from "fast-xml-parser";
export type ParsedSection = {
  title: string;
  text: string;
  order: number;
  pageNumber?: number;
};
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
function decode(bytes: Uint8Array) {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("文本必须使用 UTF-8 编码。请转换编码后重新上传。");
  }
  if (
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text) ||
    text.startsWith("%PDF-")
  )
    throw new Error("文件包含二进制内容，不是可读取文本。");
  return text.replace(/^\uFEFF/, "");
}
export function sectionText(text: string, markdown = false): ParsedSection[] {
  if (!text.trim()) throw new Error("没有提取到可读取文本。");
  if (text.length > 2_000_000) throw new Error("提取文本超过 200 万字符限制。");
  const result: ParsedSection[] = [];
  let title = "正文",
    lines: string[] = [];
  const flush = () => {
    if (lines.join("\n").trim())
      result.push({
        title,
        text: lines.join("\n").trim(),
        order: result.length,
      });
    lines = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const heading = markdown
      ? line.match(/^#{1,6}\s+(.+)$/)
      : line.match(
          /^\s*((?:第[一二三四五六七八九十百千0-9]+[章回节]|Chapter\s+\d+).{0,100})$/i,
        );
    if (heading) {
      flush();
      title = heading[1];
    } else lines.push(line);
  }
  flush();
  if (!result.length)
    throw new Error("没有提取到可读取正文，不能将空章节视为解析成功。");
  return result;
}
export function parseDocument(
  bytes: Uint8Array,
  format: string,
): ParsedSection[] {
  if (bytes.length > MAX_UPLOAD_BYTES || bytes.length === 0)
    throw new Error("文件须为非空文件且不超过 5 MB。");
  if (format === "pdf")
    throw new Error(
      "PDF 解析尚未支持。请导出可复制的 UTF-8 TXT 或 Markdown；扫描件暂不做 OCR。",
    );
  if (format === "epub")
    throw new Error(
      "EPUB 解析尚未支持。请在有权使用且无 DRM 限制的情况下导出文本；不会绕过 DRM。",
    );
  if (format === "txt" || format === "md" || format === "paste")
    return sectionText(decode(bytes), format === "md");
  if (format !== "docx") throw new Error("暂不支持此文件格式。");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b)
    throw new Error("文件签名不是 DOCX 压缩文档。");
  let total = 0,
    count = 0;
  const zip = unzipSync(bytes, {
    filter: (file) => {
      count++;
      total += file.originalSize;
      if (count > 2000 || total > 20 * 1024 * 1024)
        throw new Error("压缩文档解压规模超过限制。");
      return file.name === "word/document.xml";
    },
  });
  const xml = zip["word/document.xml"];
  if (!xml) throw new Error("文档缺少 word/document.xml，不是有效 DOCX。");
  const xmlText = decode(xml);
  if (/<!DOCTYPE|<!ENTITY/i.test(xmlText))
    throw new Error("不接受含自定义实体的 XML 文档。");
  if (XMLValidator.validate(xmlText) !== true)
    throw new Error("DOCX XML 结构损坏。");
  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    removeNSPrefix: true,
    trimValues: false,
    parseTagValue: false,
    processEntities: true,
  });
  const document = parser.parse(xmlText);
  const paragraphs: string[] = [];
  const textOf = (value: unknown): string => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map(textOf).join("");
    if (value && typeof value === "object") {
      const o = value as Record<string, unknown>;
      return Object.entries(o)
        .filter(
          ([k]) =>
            !k.startsWith("@_") && k !== ":@" && k !== "pPr" && k !== "rPr",
        )
        .map(([k, v]) => (k === "br" ? "\n" : k === "tab" ? "\t" : textOf(v)))
        .join("");
    }
    return "";
  };
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) {
        if (k === "p") {
          for (const p of Array.isArray(v) ? v : [v])
            paragraphs.push(textOf(p));
        } else walk(v);
      }
    }
  };
  walk(document);
  return sectionText(paragraphs.join("\n"));
}
