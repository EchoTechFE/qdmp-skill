// Keep timing independent of synchronous git, plugin and filesystem operations.
// The worker receives only stage codes and a validated release version.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { writeSync } from "node:fs";

const stages = {
  check: "正在检查最新版本",
  inventory: "正在核对宿主安装渠道",
  download: "正在下载发布包",
  verify: "正在校验发布包",
  plugin: "正在更新宿主插件",
  personal: "正在备份并安装 Skill",
  confirm: "正在复核安装内容",
  cleanup: "正在检查旧版本缓存",
};
const endings = {
  current: "检查完成",
  reload_required: "磁盘版本已就绪",
  switch_required: "已找到可切换的安装",
  update_busy: "其他更新正在进行",
  release_check_failed: "版本检查失败",
  manual_required: "需要人工检查",
};

export async function withProgress(run) {
  // Do not alter inherited permission flags under the Node permission model.
  if (process.permission) return run();
  let worker;
  try {
    worker = new Worker(new URL(import.meta.url), {
      execArgv: [], env: {}, workerData: { channel: "qdmp-progress", start: performance.now() }
    });
  } catch { return run(); }
  // Display failure must never interrupt an installation or cause a retry.
  worker.on("error", () => {});
  const closed = new Promise(resolve => worker.once("exit", resolve));
  const send = data => {
    try { worker.postMessage(data); } catch { /* best effort */ }
  };
  const progress = (stage, version) => {
    if (Object.hasOwn(stages, stage)) send({ stage,
      version: typeof version === "string" && /^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(version) ? version : undefined });
  };
  let state;
  try {
    const result = await run(progress);
    state = result.state;
    return result;
  } finally {
    send({ done: true, state: Object.hasOwn(endings, state) ? state : null });
    // Drain the last stderr line before the caller publishes its JSON result.
    await closed;
  }
}

if (!isMainThread && parentPort && workerData?.channel === "qdmp-progress" && Number.isFinite(workerData.start)) {
  let label = stages.check, visible = false;
  function show() {
    clearTimeout(timer);
    visible = true;
    const elapsed = Math.floor((performance.now() - workerData.start) / 1000);
    // Worker console streams queue on the blocked parent. Write directly to stderr.
    writeSync(2, `[qdmp-skill] ${label}（已用 ${elapsed} 秒）\n`);
    timer = setTimeout(show, 5000);
  }
  let timer = setTimeout(show, 1000);
  parentPort.on("message", ({ stage, version, done, state }) => {
    if (done) {
      clearTimeout(timer);
      if (visible) writeSync(2, `[qdmp-skill] ${endings[state] ?? "检查未完成"}\n`);
      parentPort.close();
      return;
    }
    label = stages[stage] + (version ? " " + version : "");
    if (visible || ["personal", "plugin"].includes(stage) || (stage === "download" && version)) show();
  });
}
