import assert from "node:assert/strict";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const appId = "sample-app";
const publicOrigin = `https://${appId}.qiandaomp.com`;
const cloudAPIs = ["addCloudStorage", "queryCloudStorage", "updateCloudStorage", "removeCloudStorage"];

export async function verifyCloudWorkflow({ createPlatform, createWorkflow, request }) {
  const logs = [];
  const calls = [];
  const executed = new Set();
  let serial = 0;
  const workflow = user => {
    const state = { title: "", note: "", status: "" };
    const platform = createPlatform({
      login({ success }) { success({ code: user + "-frontend-" + ++serial }); },
      request({ url, method, header, data, success, fail }) {
        assert.equal(new URL(url).origin, publicOrigin);
        assert.equal(method, "POST");
        assert.equal(header["content-type"], "application/json");
        calls.push(url.split("/").at(-1));
        Promise.resolve(request(new URL(url).pathname, data)).then(success, fail);
      },
      showModal({ success }) { success({ confirm: true }); },
      createCanvasContext() {
        return { setFillStyle() {}, fillRect() {}, setFontSize() {}, fillText() {}, draw(_, done) { done(); } };
      },
    }, "cloud-auto", { enabled: cloudAPIs, cloudBase: () => publicOrigin, cloudAppId: appId, emit: log => logs.push(log) });
    const app = createWorkflow(state, platform.host, platform.source);
    return {
      state,
      update: (field, value) => app.update(field, value),
      async run(action) {
        await app.run(action);
        executed.add("click:" + action);
      },
    };
  };

  const first = workflow("alice");
  first.update("title", "北门散步");
  first.update("note", "本地验收合成笔记");
  await first.run("cloudSave");
  assert.match(first.state.status, /已备份/);

  const second = workflow("alice");
  await second.run("cloudRestore");
  assert.equal(second.state.title, "北门散步");
  assert.equal(second.state.note, "本地验收合成笔记");

  const outsider = workflow("bob");
  await outsider.run("cloudRestore");
  assert.match(outsider.state.status, /云端没有观察备份/);
  assert.equal(outsider.state.title, "");

  second.update("title", "南门散步");
  await second.run("cloudUpdate");
  assert.match(second.state.status, /已更新/);
  await first.run("cloudRestore");
  assert.equal(first.state.title, "南门散步");

  await second.run("cloudRemove");
  assert.match(second.state.status, /已删除/);
  await first.run("cloudRestore");
  assert.match(first.state.status, /云端没有观察备份/);

  assert.deepEqual(calls, ["insert", "query", "query", "replace", "query", "delete", "query"]);
  assert(logs.filter(log => log.phase === "cloud-request" && log.outcome === "returned").length === calls.length);
  const serialized = JSON.stringify(logs);
  for (const privateValue of ["alice", "bob", "合成笔记", "北门散步", "南门散步", "authorization"]) {
    assert(!serialized.includes(privateValue));
  }
  return executed;
}

export function stubCloudRequest() {
  const records = new Map();
  let nextId = 0;
  return (path, { code, input }) => {
    const owner = code.split("-")[0];
    const method = path.split("/").at(-1);
    let record = records.get(owner);
    let data;
    switch (method) {
      case "insert":
        record = { id: (++nextId).toString(16).padStart(24, "0"), collection: input.collection, content: input.items[0].content };
        records.set(owner, record);
        data = { data: [{ id: record.id, status: "SUCCESS" }] };
        break;
      case "query":
        data = { items: record ? [record] : [], hasMore: false };
        break;
      case "replace":
        assert.equal(input.items[0].id, record.id);
        record.content = input.items[0].content;
        data = { data: [{ id: record.id, status: "SUCCESS" }] };
        break;
      case "delete":
        assert.equal(input.ids[0], record.id);
        records.delete(owner);
        data = { data: [{ id: record.id, status: "SUCCESS" }] };
        break;
      default:
        throw new Error("unexpected request");
    }
    return { statusCode: 200, data };
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [page, backend] = process.argv.slice(2);
  const address = new URL(backend);
  assert.equal(address.hostname, "127.0.0.1");
  assert.equal(address.protocol, "http:");
  const { createPlatform } = await import(pathToFileURL(join(page, "emp-runtime.js")));
  const { createWorkflow } = await import(pathToFileURL(join(page, "workflow.js")));
  await verifyCloudWorkflow({ createPlatform, createWorkflow, async request(path, data) {
    const reply = await fetch(new URL(path, address), {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
    });
    return { statusCode: reply.status, data: await reply.json() };
  } });
}
