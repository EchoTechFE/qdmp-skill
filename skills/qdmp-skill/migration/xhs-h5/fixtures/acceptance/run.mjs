import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { verifyInteractionsAndStat, verifyPendingWorkflow, verifyWorkflow } from "./workflow-cases.mjs";
import { verifyBlockedApiFixture, writeBlockedApiFixture } from "./blocked-api-cases.mjs";
import { stubCloudRequest, verifyCloudWorkflow } from "./cloud-cases.mjs";

const { values } = parseArgs({ options: {
  cli: { type: "string" }, template: { type: "string" }, output: { type: "string" },
  rules: { type: "string" }, build: { type: "boolean" }, "frontend-deps": { type: "string" },
} });
if (!values.cli || !values.template || !values.output) {
  throw new Error("用法：node run.mjs --cli <CLI工作树> --template <官方模板> --output <新验收目录> [--rules <固定摘要原始文件>] [--build [--frontend-deps <锁文件一致的node_modules>]]");
}
if (values["frontend-deps"] && !values.build) throw new Error("--frontend-deps 只用于 --build");
const cli = join(await realpath(values.cli), "index.js");
const template = await realpath(values.template);
const out = resolve(values.output);
await mkdir(out);
const migration = fileURLToPath(new URL("../../", import.meta.url));
const profilePath = join(migration, "emp-vue3.json");
const firstProfile = JSON.parse(await readFile(profilePath, "utf8"));
const expected = JSON.parse(await readFile(new URL("./api-cases.json", import.meta.url), "utf8"));
const AdmZip = createRequire(cli)("adm-zip");
const runs = [];
const json = async p => JSON.parse(await readFile(p, "utf8"));
const hash = data => createHash("sha256").update(data).digest("hex");

function run(file, args, cwd = out) {
  const result = spawnSync(file, args, { cwd, encoding: "utf8", timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result;
}

function qdmp(...args) {
  return run(process.execPath, [cli, ...args]);
}

function check(result) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

async function snapshot(base, ignored = new Set()) {
  const result = new Map();
  async function walk(dir) {
    for (const item of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      if (ignored.has(item.name)) continue;
      const child = join(dir, item.name);
      if (item.isDirectory()) await walk(child);
      else if (item.isFile()) result.set(relative(base, child), hash(await readFile(child)));
    }
  }
  await walk(base);
  return result;
}

async function moduleAt(path) {
  return import(pathToFileURL(path));
}

const source = join(out, "field-card");
await cp(join(migration, "fixtures", "field-card-dom"), source, { recursive: true });
for (const name of ["style.css", "workflow.js"]) {
  await cp(join(migration, "fixtures", "field-card", name), join(source, name));
}
const archive = join(out, "field-card.zip");
const zip = new AdmZip();
for (const name of (await readdir(source)).sort()) zip.addFile("field-card/" + name, await readFile(join(source, name)));
await writeFile(archive, zip.toBuffer());

function convert(input, target, optional = [], useProfile = profilePath) {
  return qdmp("import", "xhs", "apply", input, "--profile", useProfile, "--template", template,
    "--output", target, ...optional);
}
const testProfile = join(out, "field-card-profile.json");
const shareCard = { title: "散步观察卡", envVersion: "trial" };
await writeFile(testProfile, JSON.stringify({ ...firstProfile, shareCard, allowPostComposer: true }));
const dir = join(out, "directory");
const directoryRun = convert(source, dir, [
  "--preview-partial", "--app-id", "sample-app", ...(values.rules ? ["--rules", resolve(values.rules)] : []),
], testProfile);
const left = check(directoryRun);
const rules = join(dir, "scan", "rules.json");
assert.equal(hash(await readFile(rules)), left.rules.sha256);
const zipped = join(out, "zip");
const right = check(convert(archive, zipped, ["--rules", rules, "--preview-partial", "--app-id", "sample-app"], testProfile));
assert.equal(left.inputHash, right.inputHash);
for (const folder of ["source", "scan", "miniapp", "evidence"]) {
  assert.deepEqual(await snapshot(join(dir, folder)), await snapshot(join(zipped, folder)), folder);
}
assert.equal((await json(join(dir, "provenance.json"))).inputType, "directory");
assert.equal((await json(join(zipped, "provenance.json"))).inputType, "zip");
runs.push("directory-zip-equivalence", values.rules ? "locked-offline-rules" : "cdn-original-bytes");

assert.equal(left.classification, "xhs-api-evidence");
assert.equal(left.rules.version, "0.1.5");
assert.equal(left.coverage.catalog, 41);
assert.equal(left.coverage.recognized, 41);
assert.equal(left.coverage.calls, 65);
assert.deepEqual(left.unresolved, []);
assert.deepEqual([...left.enabled].sort(), [...expected.preview, ...expected.serviceRequired].sort());
assert.deepEqual([...left.blocked].sort(), [...expected.blocked].sort());
assert.deepEqual(left.serviceRequired, expected.serviceRequired);
assert.deepEqual(left.cloudAdapted, expected.serviceRequired);
assert.equal(new Set([...left.enabled, ...left.blocked]).size, 41);
assert.equal(left.coverage.serviceRequired, 4);
assert.equal(left.services.length, 1);
const [cloud] = left.services;
assert.equal(cloud.id, "managed-mongodb");
assert.equal(cloud.status, "generated");
assert.equal(cloud.requirements.provisioning, "platform-preflight-after-app-binding");
assert.equal(cloud.requirements.defaultDeploymentTarget, "dev");
assert.deepEqual(cloud.requirements.deploymentTargets, ["dev", "prod"]);
assert.deepEqual(cloud.requirements.isolationKeys, ["appId", "openId", "collection"]);
assert.deepEqual(Object.fromEntries(cloud.methods.map(method => [method.sourceMethod, method.operation])), {
  addCloudStorage: "insert", queryCloudStorage: "query", removeCloudStorage: "delete", updateCloudStorage: "replace",
});
const scanLocal = check(qdmp("import", "xhs", "scan", source, "--rules", rules));
const scanZip = check(qdmp("import", "xhs", "scan", archive, "--rules", rules));
assert.deepEqual(scanLocal.services, [{ ...cloud, status: "binding-required" }]);
assert.deepEqual(scanZip.services, scanLocal.services);
for (const api of left.apis) {
  assert(api.calls.some(call => call.entryReachable && call.file === "workflow.js"), api.name);
  assert.equal(api.status, expected.preview.includes(api.name) ? "preview" : "blocked");
}
assert.equal(left.apis.find(api => api.name === "saveFile").revision, 2);
const scenarios = new Map(left.scenarios.map(scene => [scene.handler, scene.apis.map(api => api.name)]));
for (const [name, expectedApis] of Object.entries({
  saveDraft: ["setStorage"], loadDraft: ["getStorage"], storageInfo: ["getStorageInfo"],
  location: ["getLocation"], saveImage: ["saveImageToPhotosAlbum", "writeTempFile"],
})) {
  assert.deepEqual(scenarios.get(name), expectedApis);
}
assert(scenarios.get("archive").includes("saveFile"));
const events = left.events.filter(event => event.disposition === "blocked-api");
assert.equal(events.length, 10);
const serviceEvents = scanLocal.events.filter(event => event.disposition === "service-required");
assert.deepEqual(serviceEvents.map(event => event.action).sort(), ["cloudRemove", "cloudRestore", "cloudSave", "cloudUpdate"]);
const fieldPage = join(dir, "miniapp", "frontend", "src", "pages", "index");
const vue = await readFile(join(fieldPage, "index.vue"), "utf8");
for (const event of events) {
  assert(event.action);
  assert(!vue.includes("workflow.run('" + event.action + "')"), event.action);
}
assert(vue.includes('@tap="workflow.run(') && vue.includes('@input="workflow.update('));
runs.push("api-inventory-41", "blocked-actions-10-excluded", "managed-mongodb-adapters-4", "scenario-api-dependencies");

const summary = left.migrationSummary;
const note = await readFile(join(dir, "evidence", "migration-summary.md"), "utf8");
assert.deepEqual(summary, right.migrationSummary);
assert.deepEqual(summary, (await json(join(dir, "evidence", "coverage.json"))).migrationSummary);
assert.deepEqual(summary, (await json(join(dir, "miniapp", "xhs-migration-report.json"))).migrationSummary);
assert.equal(summary.counts.affectedApis, expected.blocked.length);
assert.equal(summary.counts.omitted, events.length);
for (const api of expected.blocked) assert(note.includes(api), api);
for (const event of events) {
  assert(summary.changes.some(row => row.kind === "omitted" && row.label === event.label), event.label);
  assert(directoryRun.stderr.includes(event.label));
}
assert.match(directoryRun.stderr, /完整清单.*migration-summary.md/);
assert.match(note, /分享观察图片.*share.*不支持/);
assert.doesNotMatch(note, /分享小工具卡片.*不支持/);
assert.match(note, /归档观察文件.*saveFile.*index.html:/);
assert.match(note, /pagehide.*复测/);
assert.match(note, /click → tap/);
assert.match(note, /1px → 2rpx/);
assert.match(note, /已生成云存储后端/);
runs.push("user-facing-migration-summary");

const payload = await readFile(rules);
const changed = join(out, "changed-rules.json");
await writeFile(changed, Buffer.concat([payload, Buffer.from("\n")]));
const badRules = qdmp("import", "xhs", "scan", source, "--rules", changed);
assert.notEqual(badRules.status, 0);
assert.match(badRules.stderr, /RULES_DIGEST_MISMATCH/);
const denied = join(out, "denied-output");
const noPartial = convert(source, denied, ["--rules", rules]);
assert.notEqual(noPartial.status, 0);
assert.match(noPartial.stderr, /--preview-partial/);
await assert.rejects(realpath(denied), { code: "ENOENT" });
const ambiguous = new AdmZip();
ambiguous.addFile("Card/index.html", Buffer.from("first"));
ambiguous.addFile("card/workflow.js", Buffer.from("second"));
const badZip = join(out, "collision.zip");
await writeFile(badZip, ambiguous.toBuffer());
const collision = qdmp("import", "xhs", "scan", badZip, "--rules", rules);
assert.notEqual(collision.status, 0);
assert.match(collision.stderr, /SOURCE_PATH_COLLISION/);
assert.equal(check(qdmp("import", "wechat")).status, "adapter-reserved");
runs.push("digest-rejection", "explicit-partial-required", "zip-collision-rejected", "wechat-interface-only");

const portable = join(out, "vanilla");
const basic = check(convert(join(migration, "fixtures", "vanilla-draft"), portable, ["--rules", rules]));
assert.equal(basic.adapter, "direct");
assert.equal(basic.migrationSummary.counts.affectedApis, 0);
assert.equal(basic.migrationSummary.counts.omitted, 0);
assert.match(await readFile(join(portable, "evidence", "migration-summary.md"), "utf8"), /未迁移的能力与交互\n- 本次未发现/);

const grouped = join(out, "grouped-source");
await cp(join(migration, "fixtures", "field-card"), grouped, { recursive: true });
const groupedHtml = join(grouped, "index.html");
await writeFile(groupedHtml, (await readFile(groupedHtml, "utf8")).replace("<body>", '<body><button id="outside">页外入口</button>'));
const groupedResult = check(convert(grouped, join(out, "grouped"), ["--rules", rules, "--preview-partial"], testProfile));
const omissions = groupedResult.migrationSummary.changes.filter(row => row.kind === "omitted");
for (const label of ["页外入口", "整理和分享", "分享小工具卡片", "观察挑战", "打开赞赏面板"]) {
  assert(omissions.some(row => row.label === label), label);
}
assert(omissions.find(row => row.label === "分享小工具卡片").apis.includes("AI.createModel"));
assert(!groupedResult.migrationSummary.changes.some(row => row.kind === "review" && row.label === "分享小工具卡片"));
assert.equal(groupedResult.migrationSummary.limitations.length, 0);
runs.push("parent-and-outside-root-omissions");
assert.equal(basic.coverage.events, 4);
assert.equal(basic.coverage.scenarios, 3);
const plain = await moduleAt(join(portable, "miniapp", "frontend", "src", "pages", "index", "workflow.js"));
const state = {};
let data;
const draft = plain.createWorkflow(state, {}, { miniTool: {
  async setStorage({ data: value }) { data = value; },
  async getStorage() { return { data }; },
  async getStorageInfo() { return { usedBytes: 17 }; },
} });
await draft.update("node0", "桥边");
await draft.run("action0");
assert.equal(state.node1, "已保存草稿");
await draft.update("node0", "临时改写");
await draft.run("action1");
assert.equal(state.node0, "桥边");
await draft.run("action2");
assert.equal(state.node1, "已用 17 字节");
runs.push("plain-html-js-events-workflow");

const guardedSource = join(out, "guarded-source");
await cp(join(migration, "fixtures", "vanilla-draft"), guardedSource, { recursive: true });
const guardedJs = join(guardedSource, "app.js");
const originalJs = await readFile(guardedJs, "utf8");
await writeFile(guardedJs, originalJs + "\nfunction previewHost() { return qd.getWindowInfo(); }\n");
const deniedScript = join(out, "denied-script");
const hostSource = convert(guardedSource, deniedScript, ["--rules", rules]);
assert.notEqual(hostSource.status, 0);
assert.match(hostSource.stderr, /SOURCE_SCRIPT_REVIEW/);
await assert.rejects(realpath(deniedScript), { code: "ENOENT" });
await writeFile(guardedJs, originalJs);
const guardedCss = join(guardedSource, "style.css");
await writeFile(guardedCss, '@use "theme";\n');
const deniedStyle = join(out, "denied-style");
const styleSource = convert(guardedSource, deniedStyle, ["--rules", rules]);
assert.notEqual(styleSource.status, 0);
assert.match(styleSource.stderr, /CSS_ASSET_REVIEW/);
await assert.rejects(realpath(deniedStyle), { code: "ENOENT" });
runs.push("unmapped-host-and-preprocessor-rejected");


const cloudSource = join(out, "vanilla-with-cloud");
await cp(join(migration, "fixtures", "vanilla-draft"), cloudSource, { recursive: true });
const cloudHtml = join(cloudSource, "index.html");
await writeFile(cloudHtml, (await readFile(cloudHtml, "utf8")).replace(
  '<p id="result"', '<button id="restore-cloud">恢复云备份</button><p id="result"',
));
const cloudJs = join(cloudSource, "app.js");
await writeFile(cloudJs, (await readFile(cloudJs, "utf8")) + `
document.getElementById("restore-cloud").addEventListener("click", async () => {
  const response = await api.queryCloudStorage({ collection: "notes" });
  result.textContent = String(response.items.length);
});
`);
const cloudDir = join(out, "cloud-default");
const cloudDefault = check(convert(cloudSource, cloudDir, ["--rules", rules]));
assert.equal(cloudDefault.conversion, "service-required");
assert.equal(cloudDefault.applicationBinding.status, "required-for-deployment");
assert.deepEqual(cloudDefault.serviceRequired, ["queryCloudStorage"]);
assert.deepEqual(cloudDefault.enabled, [...basic.enabled, "queryCloudStorage"]);
assert.deepEqual(cloudDefault.blocked, []);
const cloudVue = await readFile(join(cloudDir, "miniapp", "frontend", "src", "pages", "index", "index.vue"), "utf8");
assert(cloudVue.includes("恢复云备份"));
runs.push("cloud-service-converted-by-default");

const { createPlatform, classifyViewport, observeViewport } = await moduleAt(join(fieldPage, "emp-runtime.js"));
const { createWorkflow } = await moduleAt(join(fieldPage, "workflow.js"));
const { adapters: addedAdapters, events: interactionEvents } = await verifyInteractionsAndStat({
  createPlatform, createWorkflow, shareCard,
});
assert(addedAdapters.every(api => left.enabled.includes(api)));
const gyroscopeAdapters = expected.preview.filter(api => api.includes("Gyroscope"));
assert.equal(gyroscopeAdapters.length, 4);
const gyroOutput = join(out, "gyroscope");
const gyro = check(convert(join(migration, "fixtures", "gyroscope"), gyroOutput, ["--rules", rules]));
assert.deepEqual([...gyro.enabled].sort(), gyroscopeAdapters);
const gyroPage = join(gyroOutput, "miniapp", "frontend", "src", "pages", "index");
const gyroPlatform = (await moduleAt(join(gyroPage, "emp-runtime.js"))).createPlatform;
const activeListeners = new Set();
let collecting = false;
let frameCount = 0;
const gyroStub = gyroPlatform({
  onGyroscopeChange(listener) { activeListeners.add(listener); },
  offGyroscopeChange(listener) { assert(activeListeners.delete(listener)); },
  startGyroscope({ success }) { collecting = true; success(); },
  stopGyroscope({ success }) { collecting = false; success(); },
}, "gyro-acceptance", { enabled: gyro.enabled, emit() {} });
const mini = gyroStub.source.miniTool;
const countFrame = ({ x, y, z }) => { assert([x,y,z].every(Number.isFinite)); frameCount++; };
mini.onGyroscopeChange(countFrame);
mini.onGyroscopeChange(countFrame);
assert.equal(activeListeners.size, 0);
assert.equal((await mini.startGyroscope({ interval: "ui" })).errMsg, "startGyroscope:ok");
assert(collecting);
const [forwardFrame] = activeListeners;
forwardFrame({ x: 1, y: 2, z: 3 });
assert.equal(frameCount, 1);
mini.offGyroscopeChange(countFrame);
assert.equal(activeListeners.size, 0);
assert(collecting);
forwardFrame({ x: 1, y: 2, z: 3 });
assert.equal(frameCount, 1);
assert.equal((await mini.stopGyroscope()).errMsg, "stopGyroscope:ok");
assert(!collecting);
const basicAdapters = expected.preview.filter(api => !addedAdapters.includes(api) && !gyroscopeAdapters.includes(api));
const execution = await verifyWorkflow({
  createPlatform, createWorkflow, enabled: basicAdapters, isolatedCacheKeys: firstProfile.isolatedCacheKeys, blocked: left.blocked,
});
const pendingLive = await verifyPendingWorkflow({
  createPlatform, createWorkflow, enabled: basicAdapters, isolatedCacheKeys: firstProfile.isolatedCacheKeys,
});
const blockedInput = join(out, "blocked-api-fixture");
const blockedOutput = join(out, "blocked-api-preview");
await writeBlockedApiFixture(blockedInput);
const blockedScan = check(qdmp("import", "xhs", "scan", blockedInput, "--rules", rules));
const blockedWithoutPreview = convert(blockedInput, blockedOutput, ["--rules", rules]);
assert.notEqual(blockedWithoutPreview.status, 0);
assert.match(blockedWithoutPreview.stderr, /--preview-partial/);
await assert.rejects(realpath(blockedOutput), { code: "ENOENT" });
const blockedPreview = check(convert(blockedInput, blockedOutput, ["--rules", rules, "--preview-partial"]));
const blockedPage = join(blockedOutput, "miniapp", "frontend", "src", "pages", "index");
const pendingBlocked = await verifyBlockedApiFixture({
  scan: blockedScan, converted: blockedPreview, page: blockedPage,
  createPlatform: (await moduleAt(join(blockedPage, "emp-runtime.js"))).createPlatform,
  createWorkflow: (await moduleAt(join(blockedPage, "workflow.js"))).createWorkflow,
});
const pendingCoverage = [...pendingLive, ...pendingBlocked].sort((left, right) => left.api.localeCompare(right.api));
assert.equal(pendingCoverage.length, 18);
assert.equal(new Set(pendingCoverage.map(item => item.api)).size, 18);
assert(pendingLive.every(item => expected.preview.includes(item.api)));
assert(pendingBlocked.every(item => expected.blocked.includes(item.api)));
runs.push("pending-api-adapters-6", "pending-api-blocked-guards-12");

const cloudEvents = await verifyCloudWorkflow({ createPlatform, createWorkflow, request: stubCloudRequest() });
const backend = join(dir, "miniapp", "backend");
const cloudRoutes = (await moduleAt(join(backend, "src", "cloud-operations.js"))).default;
assert.deepEqual([...cloudRoutes].sort(), ["delete", "insert", "query", "replace"]);
assert.match(await readFile(join(backend, "src", "runtime-entry.js"), "utf8"), /import \{ Hono \} from "hono"/);
runs.push("cloud-development-runtime-entry");
const cfg = await json(join(dir, "miniapp", "qdmp-config.json"));
assert.equal(cfg.databaseProvider, "managed-mongodb");
assert.equal(cfg.migrationSource, "xhs-h5");
assert.equal(cfg.runtime, "go");
assert.equal(cfg.mongodb, undefined);
assert.equal(cfg.appSecret, "${QDMP_APP_SECRET}");

let cloudMongoVerified = false;
if (process.env.QDMP_XHS_TEST_MONGO_URI) {
  await cp(join(dirname(cli), "test", "fixtures", "xhs-cloud", "service_test.go"),
    join(backend, "internal", "xhscloud", "service_test.go"));
  const test = spawnSync("go", ["test", "-count=1", "-v", "./..."], {
    cwd: backend, timeout: 120000, encoding: "utf8", env: {
      ...process.env, QDMP_XHS_TEST_FRONTEND_PAGE: fieldPage,
      QDMP_XHS_TEST_FRONTEND_SCRIPT: fileURLToPath(new URL("./cloud-cases.mjs", import.meta.url)),
    },
  });
  if (test.error) throw test.error;
  await writeFile(join(out, "cloud-mongodb-test.log"), test.stdout + test.stderr);
  assert.equal(test.status, 0, test.stdout + test.stderr);
  assert.match(test.stdout, /PASS: .*converted_field_card_through_EMP_adapter_and_MongoDB/);
  runs.push("cloud-adapters-actual-local-mongodb");
  cloudMongoVerified = true;
}
const supportedEvents = left.events.filter(event => event.disposition === "supported-candidate");
assert.equal(supportedEvents.length, 25);
for (const event of supportedEvents) {
  const identity = event.event + ":" + (event.action ?? event.field);
  assert(execution.executed.has(identity) || cloudEvents.has(identity) || interactionEvents.has(identity), identity);
  const expectedBinding = event.action ? "workflow.run('" + event.action + "')" : "workflow.update('" + event.field + "',";
  assert(vue.includes(expectedBinding), identity);
}
const remainingEvents = left.events.filter(event => event.disposition === "manual-review");
assert.equal(remainingEvents.length, 1);
assert.equal(remainingEvents[0].event, "pagehide");
assert(execution.suspend && vue.includes("useUnload") && vue.includes("workflow.suspend()"));
const eventCoverage = left.events.map(event => ({
  event: event.event, target: event.target, action: event.action ?? event.field ?? null,
  evidence: event.action === "shareImage" ? "unsupported-variant-runtime-guard-pass" :
    event.disposition === "supported-candidate" ? "generated-workflow-pass" :
    event.disposition === "blocked-api" ? "blocked-no-binding" :
      event.event === "pagehide" ? "lifecycle-handler-pass-host-pending" : "manual-review",
}));
const layouts = [[320, 568, "compact", "portrait"], [375, 812, "standard", "portrait"],
  [414, 896, "standard", "portrait"], [430, 932, "wide", "portrait"], [768, 1024, "tablet", "portrait"],
  [844, 390, "tablet", "landscape"]];
for (const [width, height, layout, orientation] of layouts) {
  assert.deepEqual(classifyViewport({ windowWidth: width, windowHeight: height }), { width, height, layout, orientation });
}
let fallback;
observeViewport({}, "fixture", event => { fallback = event.viewport; })();
assert.equal(fallback, null);
runs.push("24-enabled-migration-adapters", "six-synthetic-viewports", "missing-viewport-fallback");

const builds = [];
if (values.build) {
  let dependencies;
  if (values["frontend-deps"]) dependencies = await realpath(values["frontend-deps"]);
  for (const name of ["directory", "zip", "vanilla", "blocked-api-preview", "gyroscope"]) {
    const project = join(out, name, "miniapp");
    const frontend = join(project, "frontend");
    if (dependencies) {
      assert.deepEqual(await readFile(join(dirname(dependencies), "pnpm-lock.yaml")),
        await readFile(join(frontend, "pnpm-lock.yaml")), "复用的依赖须与生成工程的锁文件一致");
      await symlink(dependencies, join(frontend, "node_modules"), "dir");
    } else {
      const install = run("pnpm", ["install", "--frozen-lockfile"], frontend);
      await writeFile(join(out, "dependencies-" + name + ".log"), install.stdout + install.stderr);
      assert.equal(install.status, 0, install.stderr);
    }
    const build = run(process.execPath, [cli, "build"], project);
    await writeFile(join(out, "build-" + name + ".log"), build.stdout + build.stderr);
    assert.equal(build.status, 0, build.stderr);
    const logic = await readFile(join(frontend, "dist", "emp", "main", "logic.js"));
    assert(logic.length > 0, "构建未输出 EMP 逻辑文件：" + name);
    builds.push(name);
  }
  assert.deepEqual(
    await snapshot(join(dir, "miniapp", "frontend", "dist"), new Set(["emp"])),
    await snapshot(join(zipped, "miniapp", "frontend", "dist"), new Set(["emp"])),
  );
  runs.push("emp-build-5", "directory-zip-taro-equivalence");
}

const report = {
  checks: runs,
  ruleHash: left.rules.sha256,
  apiCoverage: left.apis.map(api => ({
    api: api.name, revision: api.revision, calls: api.calls.length,
    evidence: execution.adapters.includes(api.name) || gyroscopeAdapters.includes(api.name) ? "host-stub-pass" : addedAdapters.includes(api.name) ? "restricted-adapter-contract-pass" :
      api.disposition === "service-required" ? cloudMongoVerified ? "local-mongodb-pass" : "cloud-host-stub-pass" : "blocked-no-adapter",
  })),
  pendingCoverage,
  supportedPassed: execution.adapters.length + addedAdapters.length + gyroscopeAdapters.length,
  eventCoverage,
  blockedVerified: left.blocked.length,
  cloudAdaptersGenerated: left.cloudAdapted.length,
  cloudMongoVerified,
  visibleBlockedActions: 0,
  viewports: layouts,
  builds,
  deviceVerified: 0,
};
await writeFile(join(out, "automated-coverage.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ ...report, apiCoverage: report.apiCoverage.length, pendingCoverage: pendingCoverage.length,
  eventCoverage: eventCoverage.length, output: out }, null, 2));
