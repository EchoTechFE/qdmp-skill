import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const blockedCases = [
  ["AI.createModel", "创建观察笔记润色模型", 'window.xhs.AI.createModel("fixture-model")'],
  ["AI.generateText", "提交合成笔记并读取润色结果",
    'window.xhs.AI.createModel("fixture-model").generateText({ messages: [{ role: "user", content: "测试笔记" }] })'],
  ["getFileStorageInfo", "查询应用文件配额", "api.getFileStorageInfo()"],
  ["getMyRank", "读取当天本人名次", 'api.getMyRank({ board: 1, period: "day" })'],
  ["getRankList", "读取当天榜单条目", 'api.getRankList({ board: 1, period: "day" })'],
  ["interactionOpenApi", "打开带预填草稿的评论编辑器",
    'api.interactionOpenApi({ payload: { action: "post_comment", content: "测试草稿" }, saveToAlbum: false })'],
  ["readDir", "读取目录子项与截断状态", 'api.readDir({ dirPath: "xhsfile://usr/cards" })'],
  ["rewardAuthor", "打开赞赏面板", "api.rewardAuthor()"],
  ["saveFile", "移动临时图卡到明确的持久路径",
    'api.saveFile({ tempFilePath: "xhsfile://tmp/card.png", filePath: "xhsfile://usr/cards/card.png" })'],
  ["saveMediaToPhotosAlbum", "混合保存单视频与 Live Photo 并保留逐项回包",
    'api.saveMediaToPhotosAlbum({ items: [{ type: "video", filePath: "xhsfile://tmp/card.mp4" }, { type: "livePhoto", coverFilePath: "xhsfile://tmp/card.png", videoFilePath: "xhsfile://tmp/card.mp4" }] })'],
  ["setCloseRetentionEnabled", "设置关闭页面时的赞赏挽留", "api.setCloseRetentionEnabled({ enabled: false })"],
  ["submitScore", "把观察时长提交到指定榜单", "api.submitScore({ board: 1, score: 7 })"],
].map(([api, scenario, call], index) => ({ api, scenario, call, control: "pending-" + index, action: "action" + index }));

const controlId = "restore-control";
const controlAction = "action" + blockedCases.length;

export async function writeBlockedApiFixture(root) {
  await mkdir(root);
  const buttons = blockedCases.map(({ control, scenario }) => '<button id="' + control + '">' + scenario + '</button>');
  await writeFile(join(root, "index.html"), `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>待验收 API 对照</title><script defer src="./app.js"></script></head>
<body><main>
${buttons.join("\n")}
<button id="${controlId}">恢复对照草稿</button>
<p id="result" role="status"></p>
</main></body>
</html>
`);
  const calls = blockedCases.map(({ control, call }) => `
document.getElementById(${JSON.stringify(control)}).addEventListener("click", async () => {
  await ${call};
  result.textContent = "不应执行的动作";
});`);
  await writeFile(join(root, "app.js"), `
const api = window.xhs.miniTool;
const result = document.getElementById("result");
${calls.join("\n")}
document.getElementById(${JSON.stringify(controlId)}).addEventListener("click", async () => {
  const draft = await api.getStorage({ key: "field-card.draft" });
  result.textContent = draft.data;
});
`);
}

export async function verifyBlockedApiFixture({ scan, converted, page, createPlatform, createWorkflow }) {
  const vue = await readFile(join(page, "index.vue"), "utf8");
  const names = blockedCases.map(({ api }) => api).sort();
  assert.equal(names.length, 12);
  assert.deepEqual([...scan.blocked].sort(), names);
  assert.deepEqual([...converted.blocked].sort(), names);
  assert.deepEqual(scan.unresolved, []);
  assert.deepEqual(converted.enabled, ["getStorage"]);
  assert.equal(converted.adapter, "direct");

  const calls = [];
  const state = {};
  const native = {
    getStorage({ key, success }) {
      calls.push(key);
      success({ data: "对照草稿仍可恢复" });
    },
  };
  const { host, source } = createPlatform(native, "pending-api-fixture", { enabled: converted.enabled, emit() {} });
  const workflow = createWorkflow(state, host, source);
  assert(vue.includes('id="' + controlId + '"'));
  assert(vue.includes("workflow.run('" + controlAction + "')"));
  await workflow.run(controlAction);
  assert.deepEqual(calls, ["field-card.draft"]);
  assert(Object.values(state).includes("对照草稿仍可恢复"));
  const originalState = structuredClone(state);

  const results = [];
  for (const { api, scenario, control, action } of blockedCases) {
    const item = scan.apis.find(entry => entry.name === api);
    assert.equal(item?.status, "blocked", api);
    assert.equal(item.disposition, "blocked", api);
    assert(item.reason?.trim(), api);
    assert(item.calls.some(call => call.entryReachable && call.file === "app.js"), api);
    const deps = api === "AI.generateText" ? ["AI.createModel", api] : [api];
    for (const report of [scan, converted]) {
      const event = report.events.find(entry => entry.target === "#" + control);
      assert.equal(event?.disposition, "blocked-api", api);
      assert.deepEqual(event.uses.map(use => [use.name, use.optional === true]).sort(), deps.map(name => [name, false]), api);
    }
    if (api === "saveFile") assert.equal(item.revision, 2);
    assert(!vue.includes('id="' + control + '"'), api);
    assert(!vue.includes("workflow.run('" + action + "')"), api);
    if (api.startsWith("AI.")) assert.equal(source.AI, undefined, api);
    else assert.equal(source.miniTool[api], undefined, api);

    await workflow.run(action);
    assert.deepEqual(state, originalState, api);
    assert.deepEqual(calls, ["field-card.draft"], api);
    results.push({
      api, scenario, revision: item.revision, evidence: "blocked-guard-pass", deviceEvidence: "blocked",
      reason: item.reason, checks: ["reachable-call-and-required-dependencies", "blocked-reason",
        "no-action-or-adapter", "forced-dispatch-no-side-effect"],
    });
  }
  return results;
}
