/* global window */
// The H5 entry supplies DOM rendering, and the EMP generator supplies native rendering.
function createWorkflow(state, host) {
  const source = window.xhs;
  const mini = source && source.miniTool;
  const draftKey = "field-card.draft";
  const probeKey = "field-card.acceptance.delete";
  const controlKey = "field-card.acceptance.keep";
  const probeValue = JSON.stringify({ marker: "field-card" });
  const checkActions = ["inspectLaunch", "inspectWindow", "vibrateShortCheck", "vibrateLongCheck", "holdScreen", "releaseScreen", "verifyRemove", "clearDrafts"];
  const collection = "field_cards";
  let started = 0;
  let hasWakeLock = false;
  let gyroStarted = false;
  let gyroListenerRegistered = false;
  let seconds = 0;
  let mediaPath = "";
  let archivePath = "";
  let cloudID = "";
  let launch;
  let busy = false;

  function requireApi(name, minimum) {
    if (!mini || typeof mini[name] !== "function") throw new Error("当前环境缺少 " + name);
    if (minimum && !host.supportsVersion(launch, minimum)) throw new Error("客户端版本暂不支持 " + name);
  }

  function report(message) {
    state.status = message;
    host.refresh();
  }

  function check(message) {
    state.checkResult = message;
    host.refresh();
  }

  function missing(result) {
    return result.data == null || result.data === "";
  }

  function card() {
    return { title: state.title.slice(0, 20), note: state.note.slice(0, 200), seconds };
  }

  function restore(value) {
    if (!value || typeof value.title !== "string" || typeof value.note !== "string") {
      throw new Error("草稿格式不完整");
    }
    state.title = value.title;
    state.note = value.note;
    seconds = Math.min(60, Math.max(0, Number(value.seconds) || 0));
  }

  function onMovement(frame) {
    state.movement = Math.round(Math.abs(frame.x) + Math.abs(frame.y) + Math.abs(frame.z));
  }

  async function releaseSensors() {
    if (gyroStarted) {
      await optional(async () => { await mini.stopGyroscope(); });
      gyroStarted = false;
    }
    if (gyroListenerRegistered) {
      await optional(() => mini.offGyroscopeChange(onMovement));
      gyroListenerRegistered = false;
    }
    if (hasWakeLock) {
      await optional(async () => { await mini.setKeepScreenOn({ keepScreenOn: false }); });
      hasWakeLock = false;
    }
  }

  async function optional(operation) {
    try {
      await operation();
    } catch (_) {
      // Optional device feedback never cancels the observation.
    }
  }

  async function picture() {
    if (!mediaPath) {
      requireApi("writeTempFile");
      const data = await host.renderCard(card());
      const file = await mini.writeTempFile({ data });
      if (!file.filePath) throw new Error("未得到可用的图片路径");
      mediaPath = file.filePath;
    }
    return mediaPath;
  }

  function fileRoot() {
    const env = launch && launch.miniToolEnv;
    if (!env || !env.userDataPath) throw new Error("当前容器未提供工作目录");
    return env.userDataPath;
  }

  function confirmedCloud(result) {
    const item = result.data && result.data[0];
    if (!item || item.status !== "SUCCESS" || !item.id) {
      throw new Error("云端未确认。请先恢复云端记录以核对结果。");
    }
    return item.id;
  }

  const actions = {
    async init() {
      if (!mini) return report("可以在这里预览观察卡。平台能力需要在宿主 App 中使用。");
      if (source.launchOptions) launch = source.launchOptions;
      await optional(async () => {
        requireApi("getLaunchOptions");
        launch = await mini.getLaunchOptions();
      });
      await optional(async () => {
        requireApi("getWindowInfo", 9490);
        const info = await mini.getWindowInfo();
        state.windowWidth = info.windowWidth;
      });
      report("准备好后，开始这次观察。");
    },
    async inspectLaunch() {
      requireApi("getLaunchOptions");
      const result = await mini.getLaunchOptions();
      const data = result.targetLaunch || result;
      const path = typeof data.path === "string" && /^\/?pages\/[a-zA-Z0-9_/-]+$/.test(data.path) ? "路径 " + data.path : "";
      const scene = Number.isInteger(data.scene) ? "场景 " + data.scene : "";
      const sourceVersion = data.miniToolEnv && Number.isSafeInteger(data.miniToolEnv.buildVersion) ? "源版本已读取" : "";
      const fields = [path, scene, sourceVersion].filter(Boolean);
      if (!fields.length) throw new Error("启动回包缺少可核对的路径、场景或源版本");
      check("启动参数：" + fields.join("，"));
    },
    async inspectWindow() {
      requireApi("getWindowInfo", 9490);
      const info = await mini.getWindowInfo();
      if (!(info.windowWidth > 0 && info.windowHeight > 0)) throw new Error("窗口宽高无效");
      check("窗口：" + info.windowWidth + " × " + info.windowHeight + " px");
    },
    async vibrateShortCheck() {
      requireApi("vibrateShort", 9500);
      await mini.vibrateShort({ type: "light" });
      check("已发出短振动，请确认手机触感。");
    },
    async vibrateLongCheck() {
      requireApi("vibrateLong", 9500);
      await mini.vibrateLong();
      check("已发出长振动，请确认手机触感。");
    },
    async holdScreen() {
      requireApi("setKeepScreenOn", 9550);
      await mini.setKeepScreenOn({ keepScreenOn: true });
      hasWakeLock = true;
      check("已开启常亮，请等待超过系统自动熄屏时长。");
    },
    async releaseScreen() {
      requireApi("setKeepScreenOn", 9550);
      await mini.setKeepScreenOn({ keepScreenOn: false });
      hasWakeLock = false;
      check("已关闭常亮，请确认恢复自动熄屏。");
    },
    async verifyRemove() {
      requireApi("setStorage", 9460);
      requireApi("getStorage", 9460);
      requireApi("removeStorage", 9460);
      try {
        await mini.setStorage({ key: probeKey, data: probeValue });
        await mini.setStorage({ key: controlKey, data: probeValue });
        if ((await mini.getStorage({ key: probeKey })).data !== probeValue) throw new Error("测试键未写入");
        await mini.removeStorage({ key: probeKey });
        const removed = await mini.getStorage({ key: probeKey });
        const retained = await mini.getStorage({ key: controlKey });
        if (!missing(removed) || retained.data !== probeValue) throw new Error("删除或保留对照校验失败");
        check("单条删除通过：测试键已删除，对照键仍保留。");
      } finally {
        await mini.removeStorage({ key: probeKey });
        await mini.removeStorage({ key: controlKey });
      }
    },
    async location() {
      requireApi("getLocation", 9490);
      const location = await mini.getLocation({ type: "gcj02" });
      if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
        throw new Error("定位结果缺少坐标");
      }
      report("已取得大致位置：" + location.latitude.toFixed(2) + "°，" + location.longitude.toFixed(2) + "°。位置仅在此页显示。");
    },
    async start() {
      if (started) return report("观察已开始。");
      started = host.now();
      mediaPath = "";
      await optional(async () => {
        requireApi("setKeepScreenOn", 9550);
        await mini.setKeepScreenOn({ keepScreenOn: true });
        hasWakeLock = true;
      });
      await optional(async () => {
        for (const name of ["onGyroscopeChange", "offGyroscopeChange", "startGyroscope", "stopGyroscope"]) {
          requireApi(name, 9500);
        }
        mini.onGyroscopeChange(onMovement);
        gyroListenerRegistered = true;
        await mini.startGyroscope({ interval: "ui" });
        gyroStarted = true;
      });
      await optional(async () => {
        requireApi("vibrateShort", 9500);
        await mini.vibrateShort({ type: "light" });
      });
      report("正在观察。留意一个细节，准备好后结束并绘制。");
    },
    async finish() {
      if (!started) return report("请先开始观察。");
      seconds = Math.min(60, Math.max(1, Math.round((host.now() - started) / 1000)));
      started = 0;
      mediaPath = "";
      await releaseSensors();
      await host.renderCard(card());
      await optional(async () => {
        requireApi("vibrateLong", 9500);
        await mini.vibrateLong();
      });
      report("已绘制观察图卡，本次观察 " + seconds + " 秒。");
    },
    async saveDraft() {
      requireApi("setStorage", 9460);
      await mini.setStorage({ key: draftKey, data: JSON.stringify(card()) });
      report("草稿已保存到本机。");
    },
    async loadDraft() {
      requireApi("getStorage", 9460);
      const result = await mini.getStorage({ key: draftKey });
      if (result.data == null || result.data === "") return report("本机没有观察草稿。");
      restore(JSON.parse(result.data));
      mediaPath = "";
      await host.renderCard(card());
      report("已恢复本机草稿「" + state.title + "」。");
    },
    async storageInfo() {
      requireApi("getStorageInfo", 9460);
      const info = await mini.getStorageInfo();
      report("草稿空间已用 " + info.usedBytes + " 字节，上限 " + info.limitBytes + " 字节。");
    },
    async removeDraft() {
      requireApi("removeStorage", 9460);
      await mini.removeStorage({ key: draftKey });
      report("已删除本机观察草稿。");
    },
    async clearDrafts() {
      requireApi("clearStorage", 9460);
      requireApi("getStorageInfo", 9460);
      requireApi("setStorage", 9460);
      requireApi("getStorage", 9460);
      const allowed = [draftKey, probeKey, controlKey];
      function onlyFixtureKeys(info) {
        return Array.isArray(info.keys) && info.keys.every(key => allowed.includes(key));
      }
      if (!onlyFixtureKeys(await mini.getStorageInfo())) throw new Error("无法确认当前只有测试键，已停止清空");
      if (!(await host.confirm("清空此独立测试 App 的本机测试缓存？"))) return;
      await mini.setStorage({ key: probeKey, data: probeValue });
      await mini.setStorage({ key: controlKey, data: probeValue });
      const seeded = await mini.getStorageInfo();
      if (!onlyFixtureKeys(seeded) || ![probeKey, controlKey].every(key => seeded.keys.includes(key))) {
        throw new Error("测试键清单异常，已停止清空");
      }
      await mini.clearStorage();
      const after = await mini.getStorageInfo();
      if (!Array.isArray(after.keys) || after.keys.length || !missing(await mini.getStorage({ key: probeKey }))
        || !missing(await mini.getStorage({ key: controlKey }))) throw new Error("清空后的缓存校验失败");
      check("清空缓存通过：两个测试键已清除，缓存键清单为空。");
    },
    async saveImage() {
      requireApi("saveImageToPhotosAlbum", 9420);
      const filePath = await picture();
      // Exercise the callback API without double-invoking the native side effect.
      await new Promise((resolve, reject) => {
        let terminal;
        mini.saveImageToPhotosAlbum({
          filePath,
          success(result) { terminal = () => resolve(result); },
          fail(error) { terminal = () => reject(error); },
          complete() {
            if (terminal) terminal();
            else reject(new Error("相册回调缺少终态"));
          }
        });
      });
      report("图片已保存到相册。");
    },
    async saveMediaProbe() {
      requireApi("saveMediaToPhotosAlbum", 9560);
      const filePath = await picture();
      const result = await mini.saveMediaToPhotosAlbum({ items: [{ type: "image", filePath }] });
      const first = result && Array.isArray(result.results) && result.results[0];
      if (!first || result.results.length !== 1 || first.index !== 0 || first.errCode !== 0) {
        throw new Error("统一媒体保存未得到单图成功回包");
      }
      report("已收到单图保存回包，请到相册核对。");
    },
    async archive() {
      for (const name of ["mkdir", "writeFile", "appendFile", "readFile", "readDir", "statFile", "getFileStorageInfo", "saveFile"]) {
        requireApi(name, 9490);
      }
      const dirPath = fileRoot() + "/field-card";
      await mini.mkdir({ dirPath, recursive: true });
      const filePath = dirPath + "/observation.txt";
      const value = card();
      await mini.writeFile({ filePath, data: value.title, encoding: "utf8" });
      await mini.appendFile({ filePath, data: "\n" + value.note, encoding: "utf8" });
      const result = await mini.readFile({ filePath, encoding: "utf8" });
      if (result.data !== value.title + "\n" + value.note) throw new Error("归档校验失败");
      const entries = await mini.readDir({ dirPath });
      const stat = await mini.statFile({ filePath });
      const quota = await mini.getFileStorageInfo();
      const image = await mini.saveFile({ tempFilePath: await picture(), filePath: dirPath + "/observation.png" });
      archivePath = image.savedFilePath;
      mediaPath = "";
      report("已归档图片与笔记，目录含 " + entries.files.length + " 项，笔记 " + stat.size + " 字节，空间上限 " + quota.limitBytes + " 字节。");
    },
    async removeArchive() {
      requireApi("unlink", 9490);
      if (!archivePath) return report("请先完成本次归档。");
      if (!(await host.confirm("删除本次归档的图片和笔记？"))) return;
      await mini.unlink({ filePath: archivePath });
      archivePath = "";
      await mini.unlink({ filePath: fileRoot() + "/field-card/observation.txt" });
      report("本次观察归档已删除。");
    },
    async cloudSave() {
      requireApi("addCloudStorage", 9510);
      if (cloudID) return report("本次已有云备份，可直接更新。");
      if (!(await host.confirm("将标题和观察笔记保存到当前账号的云备份？"))) return;
      cloudID = confirmedCloud(await mini.addCloudStorage({ collection, items: [{ content: card() }] }));
      report("已备份到云端。");
    },
    async cloudRestore() {
      requireApi("queryCloudStorage", 9510);
      const result = await mini.queryCloudStorage({ collection, limit: 20 });
      if (!result.items.length) {
        cloudID = "";
        return report("云端没有观察备份。");
      }
      const item = result.items.find(value => value.id === cloudID) || result.items[0];
      restore(item.content);
      cloudID = item.id;
      mediaPath = "";
      await host.renderCard(card());
      report("已恢复一条云端观察。");
    },
    async cloudUpdate() {
      requireApi("updateCloudStorage", 9510);
      if (!cloudID) return report("请先备份或恢复一条观察。");
      confirmedCloud(await mini.updateCloudStorage({ collection, items: [{ id: cloudID, content: card() }] }));
      report("已更新本次云备份。");
    },
    async cloudRemove() {
      requireApi("removeCloudStorage", 9510);
      if (!cloudID || !(await host.confirm("删除选中的云备份？"))) return;
      confirmedCloud(await mini.removeCloudStorage({ collection, ids: [cloudID] }));
      cloudID = "";
      report("已删除选中的云备份。");
    },
    async caption() {
      if (!source || !source.AI || typeof source.AI.createModel !== "function") throw new Error("当前工具没有 AI 权限");
      if (!(await host.confirm("发送当前观察笔记给小红书 AI 润色？"))) return;
      const model = source.AI.createModel("DeepSeek-V4.1-Flash-1017");
      const result = await model.generateText({
        messages: [{ role: "system", content: "润色观察笔记，保留原意，输出一句中文。" }, { role: "user", content: card().note }],
        max_output_tokens: 120
      });
      const choice = result.choices && result.choices[0];
      if (!choice || !choice.message || !choice.message.content) throw new Error("AI 没有返回可用文本");
      state.note = choice.message.content.slice(0, 200);
      mediaPath = "";
      report("已更新笔记，结束观察后可重新绘制。");
    },
    async post() {
      requireApi("postNote", 9430);
      const { title, note } = card();
      await mini.postNote({ title, content: note, pageType: "photo_publish", mediaInfo: { image_resources: [{ url: await picture() }] } });
      report("已返回发布流程。");
    },
    async comment() {
      requireApi("interactionOpenApi", 9490);
      await mini.interactionOpenApi({ payload: { action: "post_comment", content: card().note }, saveToAlbum: false });
    },
    async shareCard() {
      requireApi("share", 9530);
      await mini.share({ type: "card" });
      report("已返回分享面板。");
    },
    async shareImage() {
      requireApi("share", 9530);
      await mini.share({ type: "image", image_resource: await picture() });
      report("已返回图片分享面板。");
    },
    async submitRank() {
      requireApi("submitScore", 9510);
      if (!seconds || !(await host.confirm("将本次观察秒数提交到体验榜？"))) return;
      const result = await mini.submitScore({ board: 1, score: seconds });
      report("你的最高观察成绩为 " + result.score + " 秒。");
    },
    async rankList() {
      requireApi("getRankList", 9510);
      const result = await mini.getRankList({ board: 1, period: "day" });
      state.ranking = result.data.slice(0, 5).map(row => row.rank + " · " + (row.nickname || "观察者") + " · " + row.score + " 秒").join("\n") || "今天暂无成绩。";
      host.refresh();
    },
    async myRank() {
      requireApi("getMyRank", 9510);
      const result = await mini.getMyRank({ board: 1, period: "day" });
      state.ranking = result.status === "EXACT" ? "你的名次为第 " + result.rank + " 名。" : result.status === "OVER_LIMIT" ? "你的名次在 500 名之外。" : "今天暂未上榜。";
      host.refresh();
    },
    async reward() {
      requireApi("rewardAuthor", 9533);
      await mini.rewardAuthor();
      report("已返回赞赏面板。");
    },
    async setupReward() {
      requireApi("setCloseRetentionEnabled", 9533);
      await mini.setCloseRetentionEnabled({ enabled: false });
      report("关闭工具时将不弹出本工具的赞赏提示。");
    },
  };

  return {
    async run(action) {
      if (busy) return;
      busy = true;
      try {
        await actions[action]();
      } catch (error) {
        const notify = checkActions.includes(action) ? check : report;
        notify("操作未完成 · " + (error.errMsg || error.message || "未知失败"));
      } finally {
        busy = false;
      }
    },
    update(field, value) {
      state[field] = value;
      mediaPath = "";
    },
    async suspend() {
      started = 0;
      await releaseSensors();
    },
  };
}
