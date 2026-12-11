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
