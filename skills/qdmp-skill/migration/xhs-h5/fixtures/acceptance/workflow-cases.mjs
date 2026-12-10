import assert from "node:assert/strict";

const draft = "field-card.draft";
const temporaryFile = "echofile://tmp/generated-card.png";
const canvasArgs = { canvasId: "card", fileType: "png" };

function createHost() {
  const storage = new Map();
  const calls = [];
  const denied = new Set();
  let availableSize = { currentSize: 2, limitSize: 10240 };
  let coords = { latitude: "31.2", longitude: "121.5" };
  const record = (name, transform = () => ({})) => ({ success, fail, complete, ...input }) => {
    calls.push({ name, input });
    if (denied.has(name)) {
      fail({ errCode: 403, errMsg: "测试权限拒绝" });
    } else {
      success(transform(input));
    }
    complete?.();
  };
  const native = {
    getLaunchOptionsSync() { return { path: "pages/index/index", scene: 1001 }; },
    getWindowInfo() { return { windowWidth: 375, windowHeight: 812 }; },
    getLocation: record("getLocation", () => ({ data: coords })),
    setStorage: record("setStorage", ({ key, data }) => { storage.set(key, data); }),
    getStorage: record("getStorage", ({ key }) => ({
      data: JSON.stringify({ errMsg: "getStorage:ok", data: storage.get(key) ?? "" }),
    })),
    getStorageInfo: record("getStorageInfo", () => ({ result: { keys: [...storage.keys()], ...availableSize } })),
    removeStorage: record("removeStorage", ({ key }) => { storage.delete(key); }),
    clearStorage: record("clearStorage", () => { storage.clear(); }),
    vibrateShort: record("vibrateShort"),
    vibrateLong: record("vibrateLong"),
    setKeepScreenOn: record("setKeepScreenOn"),
    showModal: record("showModal", () => ({ confirm: true })),
    createCanvasContext(id) {
      assert.equal(id, "card");
      return { setFillStyle() {}, fillRect() {}, setFontSize() {}, fillText() {}, draw(_, done) { done(); } };
    },
    canvasToTempFilePath: record("canvasToTempFilePath", () => ({ tempFilePath: temporaryFile })),
    saveImageToPhotosAlbum: record("saveImageToPhotosAlbum"),
  };
  return {
    native, storage, calls, denied,
    setCapacity(value) { availableSize = value; },
    setCoordinates(value) { coords = value; },
  };
}

export async function verifyWorkflow({ createPlatform, createWorkflow, enabled, isolatedCacheKeys, blocked }) {
  const target = createHost();
  const events = [];
  const build = "field-card-auto";
  const state = { title: "雨后的街角", note: "树叶上的水珠", status: "", checkResult: "" };
  const snapshot = createPlatform(target.native, build, { enabled, isolatedCacheKeys, emit: event => events.push(event) });
  let clock = 1000;
  const workflow = createWorkflow(state, { ...snapshot.host, now: () => clock }, snapshot.source);
  const tests = new Map();
  const executed = new Set();
  async function perform(action) {
    await workflow.run(action);
    executed.add("click:" + action);
  }
  function input(field, value) {
    workflow.update(field, value);
    assert.equal(state[field], value);
    executed.add("input:" + field);
  }
  async function step(name, action, verify) {
    const before = events.length;
    await action();
    verify();
    const observations = events.slice(before).filter(event => event.name === name);
    const isDeviceFeedback = ["vibrateShort", "vibrateLong", "setKeepScreenOn"].includes(name);
    assert.deepEqual(observations.map(event => event.outcome), isDeviceFeedback
      ? ["started", "native-started", "native-reply", "native-reply", "bridge-returned"]
      : ["started", "bridge-returned"], name);
    if (isDeviceFeedback) {
      assert.deepEqual(observations.filter(event => event.outcome === "native-reply").map(({ source, result }) =>
        [source, result]), [["success-callback", "accepted"], ["complete-callback", "observed"]]);
    }
    tests.set(name, true);
  }

  assert.deepEqual(Object.keys(snapshot.source.miniTool).sort(), [...enabled].sort());
  for (const name of blocked) {
    assert.equal(snapshot.source.miniTool[name], undefined, name);
    if (name.startsWith("AI.")) assert.equal(snapshot.source.AI, undefined);
  }

  await perform("init");
  assert.equal(state.windowWidth, 375);
  await step("getLaunchOptions", () => perform("inspectLaunch"), () => assert.match(state.checkResult, /pages\/index\/index.*1001/));
  await step("getWindowInfo", () => perform("inspectWindow"), () => assert.match(state.checkResult, /375 × 812/));
  await step("vibrateShort", () => perform("vibrateShortCheck"), () =>
    assert.deepEqual(target.calls.at(-1), { name: "vibrateShort", input: { type: "light" } }));
  await step("vibrateLong", () => perform("vibrateLongCheck"), () => assert.equal(target.calls.at(-1).name, "vibrateLong"));
  await step("setKeepScreenOn", () => perform("holdScreen"), () => assert.equal(target.calls.at(-1).input.keepScreenOn, true));
  await perform("releaseScreen");
  assert.equal(target.calls.at(-1).input.keepScreenOn, false);

  input("title", "桥边二号");
  input("note", "第二张图卡");
  await step("setStorage", () => perform("saveDraft"), () => {
    assert.deepEqual(target.storage.get(draft), { title: "桥边二号", note: "第二张图卡", seconds: 0 });
    assert.match(state.status, /草稿已保存/);
  });
  input("title", "覆盖前的临时输入");
  await step("getStorage", () => perform("loadDraft"), () => {
    assert.equal(state.title, "桥边二号");
    assert.equal(state.note, "第二张图卡");
  });
  await step("getStorageInfo", () => perform("storageInfo"), () => assert.match(state.status, /2048 字节，上限 10485760/));
  target.setCapacity({ currentSize: "217", limitSize: "10485760" });
  await perform("storageInfo");
  assert.match(state.status, /217 字节，上限 10485760/);
  target.setCapacity({ currentSize: 1, limitSize: 17 });
  await perform("storageInfo");
  assert.match(state.status, /操作未完成/);
  target.setCapacity({ currentSize: 2, limitSize: 10240 });

  target.storage.set("unrelated", "keep");
  await step("removeStorage", () => perform("removeDraft"), () => {
    assert.equal(target.storage.has(draft), false);
    assert.equal(target.storage.get("unrelated"), "keep");
  });
  await perform("verifyRemove");
  assert.match(state.checkResult, /单条删除通过/);
  assert.equal(target.storage.get("unrelated"), "keep");
  await perform("clearDrafts");
  assert.match(state.checkResult, /已停止清空/);
  assert(!target.calls.some(call => call.name === "clearStorage"));
  target.storage.delete("unrelated");
  await step("clearStorage", () => perform("clearDrafts"), () => {
    assert.equal(target.storage.size, 0);
    assert.match(state.checkResult, /清空缓存通过/);
  });

  await step("getLocation", () => perform("location"), () => assert.match(state.status, /31.20.*121.50/));
  target.denied.add("getLocation");
  await perform("location");
  assert.match(state.status, /操作未完成/);
  target.denied.delete("getLocation");
  target.setCoordinates({ latitude: 181, longitude: 1 });
  await perform("location");
  assert.match(state.status, /操作未完成/);

  const mini = snapshot.source.miniTool;
  await assert.rejects(mini.writeTempFile({ data: "arbitrary" }), error => /只支持.*图卡/.test(error.errMsg));
  await assert.rejects(mini.saveImageToPhotosAlbum({ filePath: "unowned" }), error => /只保存本会话/.test(error.errMsg));
  assert(!target.calls.some(call => ["canvasToTempFilePath", "saveImageToPhotosAlbum"].includes(call.name)));
  await perform("start");
  clock = 3000;
  await perform("finish");
  const start = events.length;
  await perform("saveImage");
  assert.match(state.status, /图片已保存到相册/);
  assert.deepEqual(target.calls.filter(call => ["canvasToTempFilePath", "saveImageToPhotosAlbum"].includes(call.name)), [
    { name: "canvasToTempFilePath", input: canvasArgs },
    { name: "saveImageToPhotosAlbum", input: { filePath: temporaryFile } },
  ]);
  for (const name of ["writeTempFile", "saveImageToPhotosAlbum"]) {
    assert.deepEqual(events.slice(start).filter(e => e.name === name).map(e => e.outcome), ["started", "bridge-returned"]);
    tests.set(name, true);
  }
  target.denied.add("saveImageToPhotosAlbum");
  await perform("saveImage");
  assert.match(state.status, /操作未完成/);
  assert.equal(events.at(-1).outcome, "bridge-failed");
  await perform("holdScreen");
  await workflow.suspend();
  assert.deepEqual(target.calls.at(-1), { name: "setKeepScreenOn", input: { keepScreenOn: false } });
  assert.deepEqual([...tests.keys()].sort(), [...enabled].sort());
  assert(events.every(event => event.build === build && !("args" in event)));
  return { adapters: [...tests.keys()].sort(), executed, suspend: true };
}

export async function verifyPendingWorkflow({ createPlatform, createWorkflow, enabled, isolatedCacheKeys }) {
  function setup(changeNative = () => {}) {
    const target = createHost();
    changeNative(target);
    const events = [];
    const platform = createPlatform(target.native, "pending-workflow", {
      enabled, isolatedCacheKeys, emit: event => events.push(event),
    });
    const state = { title: "自动化观察", note: "测试草稿", status: "", checkResult: "" };
    let time = 1000;
    const workflow = createWorkflow(state, { ...platform.host, now: () => time }, platform.source);
    return { ...target, events, state, workflow, mini: platform.source.miniTool, advance: () => { time += 2000; } };
  }

  const feedback = setup(({ native, calls }) => {
    native.canIUse = () => false;
    for (const api of ["vibrateShort", "vibrateLong", "setKeepScreenOn"]) {
      native[api] = ({ success, fail, complete, ...input }) => {
        calls.push({ api, input });
        fail({ errMsg: api + ":fail: handler not registered" });
        complete();
      };
    }
  });

  const expectedFeedback = [
    { api: "vibrateShort", scenario: "短振三个强度的宿主拒绝与页面降级",
      action: "vibrateShortCheck", input: { type: "light" }, extraOptions: [{ type: "medium" }, { type: "heavy" }] },
    { api: "vibrateLong", scenario: "无业务参数的长振被宿主拒绝",
      action: "vibrateLongCheck", input: {}, extraOptions: [] },
    { api: "setKeepScreenOn", scenario: "常亮开启和释放均被宿主拒绝",
      action: "holdScreen", input: { keepScreenOn: true }, extraOptions: [] },
  ];
  for (const { api, action, input, extraOptions } of expectedFeedback) {
    await feedback.workflow.run(action);
    assert.match(feedback.state.checkResult, /^操作未完成/);
    for (const options of extraOptions) {
      await assert.rejects(feedback.mini[api](options), { errMsg: /handler not registered/ });
    }
    if (api === "setKeepScreenOn") {
      await feedback.workflow.run("releaseScreen");
      assert.match(feedback.state.checkResult, /^操作未完成/);
    }
    const inputs = api === "setKeepScreenOn" ? [input, { keepScreenOn: false }] : [input, ...extraOptions];
    assert.deepEqual(feedback.calls.filter(call => call.api === api).map(call => call.input), inputs, api);
    const seen = feedback.events.filter(event => event.name === api);
    assert.deepEqual(seen.filter(event => event.outcome === "native-started").map(event =>
      [event.supported, event.present, event.input]), inputs.map(input => [false, true, input]), api);
    assert.deepEqual(seen.filter(event => event.outcome === "native-reply").map(event =>
      [event.source, event.result, event.message]), inputs.flatMap(() => [
      ["fail-callback", "rejected", "missing-handler"], ["complete-callback", "observed", "absent"],
    ]), api);
    assert.equal(seen.filter(event => event.outcome === "unavailable").length, inputs.length, api);
    assert(!seen.some(event => event.outcome === "bridge-returned"), api);
  }

  const beforeObservation = feedback.calls.length;
  await feedback.workflow.run("start");
  assert.match(feedback.state.status, /^正在观察/);
  feedback.advance();
  await feedback.workflow.run("finish");
  assert.match(feedback.state.status, /已绘制观察图卡/);
  assert.deepEqual(feedback.calls.slice(beforeObservation), [
    { api: "setKeepScreenOn", input: { keepScreenOn: true } },
    { api: "vibrateShort", input: { type: "light" } },
    { api: "vibrateLong", input: {} },
  ], "未取得常亮时不会在结束观察时发释放请求");

  const launchData = { path: "pages/index/index", scene: 1001, query: { source: "fixture-query" } };
  const launch = setup(({ native }) => { native.getLaunchOptionsSync = () => launchData; });
  assert.deepEqual((await launch.mini.getLaunchOptions()).targetLaunch, launchData);
  await launch.workflow.run("inspectLaunch");
  assert.match(launch.state.checkResult, /pages\/index\/index.*场景 1001/);
  assert(!JSON.stringify(launch.events).includes("fixture-query"));
  launch.native.getLaunchOptionsSync = () => ({});
  await launch.workflow.run("inspectLaunch");
  assert.match(launch.state.checkResult, /^操作未完成.*启动回包缺少/);
  delete launch.native.getLaunchOptionsSync;
  await launch.workflow.run("inspectLaunch");
  assert.match(launch.state.checkResult, /^操作未完成.*getLaunchOptionsSync/);
  assert.equal(launch.events.at(-1).outcome, "unavailable");

  const removal = setup();
  removal.storage.set(draft, { title: "待删除" });
  removal.storage.set("fixture.control", "保留");
  removal.denied.add("removeStorage");
  await removal.workflow.run("removeDraft");
  assert.match(removal.state.status, /^操作未完成/);
  assert.deepEqual(removal.storage.get(draft), { title: "待删除" });
  assert.equal(removal.storage.get("fixture.control"), "保留");
  removal.denied.delete("removeStorage");
  await removal.workflow.run("removeDraft");
  assert.match(removal.state.status, /已删除本机观察草稿/);
  assert.equal((await removal.mini.getStorage({ key: draft })).data, "");
  assert.equal((await removal.mini.getStorage({ key: "fixture.control" })).data, "保留");
  await removal.workflow.run("verifyRemove");
  assert.match(removal.state.checkResult, /测试键已删除，对照键仍保留/);

  const clear = setup();
  clear.storage.set(draft, "测试草稿");
  clear.storage.set("fixture.control", "保留");
  await assert.rejects(clear.mini.clearStorage(), { errMsg: /隔离缓存/ });
  await clear.workflow.run("clearDrafts");
  assert.match(clear.state.checkResult, /已停止清空/);
  assert.equal(clear.storage.get("fixture.control"), "保留");
  assert(!clear.calls.some(call => call.name === "clearStorage" || call.name === "showModal"));

  clear.storage.delete("fixture.control");
  clear.native.showModal = ({ success }) => success({ confirm: false });
  await clear.workflow.run("clearDrafts");
  assert.equal(clear.storage.get(draft), "测试草稿");
  assert(!clear.calls.some(call => call.name === "clearStorage" || call.name === "setStorage"));

  const readKeys = clear.native.getStorageInfo;
  clear.native.getStorageInfo = ({ success }) => success({ currentSize: 2, limitSize: 10240 });
  await assert.rejects(clear.mini.clearStorage(), { errMsg: /隔离缓存/ });
  assert(!clear.calls.some(call => call.name === "clearStorage"));
  clear.native.getStorageInfo = readKeys;
  clear.native.showModal = ({ success }) => success({ confirm: true });
  await clear.workflow.run("clearDrafts");
  assert.match(clear.state.checkResult, /两个测试键已清除，缓存键清单为空/);
  assert.deepEqual((await clear.mini.getStorageInfo()).keys, []);
  assert.equal(clear.calls.filter(call => call.name === "clearStorage").length, 1);

  return [
    ...expectedFeedback.map(({ api, scenario }) => ({
      api, scenario, evidence: "host-rejection-replay-pass", deviceEvidence: "failed-on-tested-android",
      checks: ["native-input-and-one-call-per-button", "false-probe-and-fail-callback", "no-false-success",
        "optional-feedback-does-not-stop-observation"],
    })),
    { api: "getLaunchOptions", scenario: "启动字段读取和不完整回包", evidence: "host-stub-pass", deviceEvidence: "pending",
      checks: ["path-and-scene-visible", "query-preserved-without-logging", "empty-or-missing-method-fails"] },
    { api: "removeStorage", scenario: "删除并读回，同时保留对照键", evidence: "host-stub-pass", deviceEvidence: "pending",
      checks: ["permission-rejection-preserves-both", "target-absent-after-delete", "control-value-retained"] },
    { api: "clearStorage", scenario: "清空独占缓存与拦截不安全清空", evidence: "host-stub-pass", deviceEvidence: "pending",
      checks: ["foreign-or-missing-key-list-blocked", "cancel-preserves-cache", "confirmed-clear-and-empty-readback"] },
  ];
}

export async function verifyInteractionsAndStat({ createPlatform, createWorkflow, shareCard }) {
  const target = createHost();
  const root = "echofile://usr/xhs-migration-files";
  const files = new Map([
    [root, { mode: 0x4000, size: 0 }],
    [root + "/observation.txt", { mode: 0x8000, size: 10 }],
  ]);
  target.native.env = { USER_DATA_PATH: "echofile://usr" };
  target.native.getFileSystemManager = () => ({ stat({ path, success }) {
    assert(files.has(path));
    success({ stats: files.get(path) });
  } });
  target.native.share = ({ success, fail, complete, ...input }) => {
    target.calls.push({ name: "share", input });
    success({ errMsg: "share:cancel" });
    complete();
  };
  target.native.openPost = ({ success, fail, complete, ...input }) => {
    target.calls.push({ name: "openPost", input });
    success({ errMsg: "openPost:cancel" });
    complete();
  };
  const enabled = ["postNote", "share", "statFile", "writeTempFile"];
  const { source, host } = createPlatform(target.native, "field-card-interactions", {
    enabled, shareCard, allowPostComposer: true, migrationAppId: "sample-app", emit() {},
  });
  const mini = source.miniTool;
  assert.deepEqual(await mini.statFile({ filePath: "qdmp-migration://files/observation.txt" }), { isDir: false, size: 10, errMsg: "statFile:ok" });
  assert.deepEqual(await mini.share({ type: "card" }), { cancelled: true, errMsg: "share:ok" });
  assert.deepEqual(target.calls.at(-1), { name: "share", input: {
    type: "link", title: shareCard.title, url: "https://qiandao.com/miniapp?appId=sample-app&type=ex&path=pages%2Findex%2Findex",
  } });
  await assert.rejects(mini.share({ type: "image" }), { errMsg: /已配置的本小程序卡片/ });
  const data = await host.renderCard({ title: "图卡", note: "验收", seconds: 2 });
  const { filePath } = await mini.writeTempFile({ data });
  await assert.rejects(mini.postNote({
    title: "图卡", content: "验收", pageType: "photo_publish", mediaInfo: { image_resources: [{ url: filePath }] },
  }), { errMsg: /用户取消/ });
  const draft = target.calls.at(-1);
  assert.equal(draft.name, "openPost");
  assert.equal(draft.input.appId, "sample-app");
  assert.equal(draft.input.title, "图卡");
  assert.equal(draft.input.content, "验收");
  assert.deepEqual(JSON.parse(Buffer.from(draft.input.files, "base64").toString()), [
    { mimeType: "image", fileType: "file", value: filePath },
  ]);
  const state = { title: "图卡", note: "验收", status: "" };
  const workflow = createWorkflow(state, host, source);
  await workflow.run("start");
  await workflow.run("finish");
  await workflow.run("shareCard");
  assert.match(state.status, /已返回分享面板/);
  await workflow.run("post");
  assert.match(state.status, /用户取消/);
  const beforeImage = target.calls.filter(call => call.name === "share").length;
  await workflow.run("shareImage");
  assert.match(state.status, /已配置的本小程序卡片/);
  assert.equal(target.calls.filter(call => call.name === "share").length, beforeImage);
  return { adapters: ["postNote", "share", "statFile"], events: new Set(["click:shareCard", "click:post", "click:shareImage"]) };
}
