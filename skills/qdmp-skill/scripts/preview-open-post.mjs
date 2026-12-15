#!/usr/bin/env node

import { readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const usage = "用法：node preview-open-post.mjs --image <本地主图> --out <新文件.html> " +
  "[--cover <SPU 本地配图>] [--app-icon <小程序本地图标>] [--text <按钮文案>] [--type imageLabel|button|compare|both]";

function imageData(path) {
  if (!statSync(path).isFile()) throw new Error("请选择本地图片文件");
  const bytes = readFileSync(path);
  const header = bytes.toString("latin1", 0, 12);
  let mime;
  if (header.startsWith("\x89PNG\r\n\x1a\n")) mime = "image/png";
  else if (header.startsWith("\xff\xd8\xff")) mime = "image/jpeg";
  else if (/^GIF8[79]a/.test(header)) mime = "image/gif";
  else if (header.startsWith("RIFF") && header.endsWith("WEBP")) mime = "image/webp";
  if (!mime || bytes.length <= 12) throw new Error("请使用 PNG、JPEG、WebP 或 GIF 图片：" + path);
  return "data:" + mime + ";base64," + bytes.toString("base64");
}

function main() {
  const string = { type: "string" };
  const { values } = parseArgs({ options: {
    image: string, out: string, cover: string, "app-icon": string, text: string, type: string,
    help: { type: "boolean", short: "h" },
  } });
  const { image, out, cover, "app-icon": appIcon, text, type = "compare" } = values;
  if (values.help) return console.log(usage);
  if (!image || !out || !/\.html$/i.test(out)) throw new Error("请指定 --image 和以 .html 结尾的 --out");
  if (!["imageLabel", "button", "compare", "both"].includes(type)) throw new Error("--type 无效");
  if (type === "button" && cover !== undefined) throw new Error("按钮标签不能使用 --cover，预览小程序图标请用 --app-icon");
  if (type === "imageLabel" && appIcon !== undefined) throw new Error("呼吸点标签不能使用 --app-icon，SPU 配图请用 --cover");
  if (text !== undefined && Array.from(text).length > 15) throw new Error("按钮文案最多 15 个字");

  const template = readFileSync(new URL("../assets/open-post-preview.html", import.meta.url), "utf8");
  const start = '<script id="preset" type="application/json">';
  const parts = template.split(start + "{}</script>");
  if (parts.length !== 2) throw new Error("预览模板须有且仅有一个 preset 占位符");
  const preset = { image: imageData(image), type };
  if (cover !== undefined) preset.cover = imageData(cover);
  if (appIcon !== undefined) preset.appIcon = imageData(appIcon);
  if (type !== "imageLabel" && text !== undefined) preset.text = text;
  // 文案里的 </script> 不得提前结束标签。join 会原样保留 $& 等字符串。
  const json = JSON.stringify(preset).replaceAll("<", "\\u003c");
  const output = resolve(out);
  writeFileSync(output, parts.join(start + json + "</script>"), { flag: "wx", mode: 0o600 });
  console.log("离线预览已生成：" + output);
}

try {
  main();
} catch (error) {
  console.error(error.code === "EEXIST" ? "输出文件已存在，请改用新路径" : error.message);
  console.error(usage);
  process.exitCode = 1;
}
