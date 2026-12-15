import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildOpenPostParams, readOpenPostResult } from "../skills/qdmp-skill/assets/open-post.mjs";

const spuId = "1035310528576136310";
const decode = value => JSON.parse(Buffer.from(value, "base64").toString("utf8"));
const picture = { mimeType: "image/jpeg", fileType: "url", value: "https://example.com/post.jpg" };
const position = x => ({ deltaAngle: 0, centerPointRatio: { x, y: 0.5 }, sizeRatio: { width: 0.3, height: 0.1 } });
const button = {
  showType: "button", text: "做同款✨", link: "https://qiandao.com/miniapp?appId=demo",
  position: position(0.25),
};
const imageLabel = {
  showType: "imageLabel", text: "查看商品🛒", link: "https://example.com/product",
  relatedType: "SPU", relatedId: spuId, position: position(0.75),
  image: { ...picture, value: "https://example.com/product.jpg" },
};

test("openPost preserves both anchors, Unicode and long IDs while encoding only files and labels", () => {
  const qd = { getAccountInfoSync: () => ({ miniProgram: { appId: "current" } }) };
  const files = [{ ...picture, anchor: [button, imageLabel] }];
  const labels = [{ id: spuId, type: "spu" }, { id: "1888802", type: "tag" }];
  const bizData = { ShowTitle: "查看详情", path: "pages/view/index", query: "id=" + spuId };
  const fields = { islandId: "300358", title: "我的收藏", content: "第一行\n第二行🎉" };
  const input = { ...fields, files, labels, bizData };
  const params = buildOpenPostParams(qd, structuredClone(input));
  const decodedFiles = decode(params.files);
  const [decodedButton, decodedLabel] = decodedFiles[0].anchor;
  assert.ok(!Object.hasOwn(decodedButton, "image"));
  assert.deepEqual(decodedLabel.image, imageLabel.image);
  assert.deepEqual({
    ...params, files: decodedFiles, labels: decode(params.labels), bizData: JSON.parse(params.bizData),
  }, { ...input, appId: "current" });
});

test("openPost rejects image on button and validates image on imageLabel", () => {
  const withImage = (anchor, image) => buildOpenPostParams({}, {
    files: [{ ...picture, anchor: [{ ...anchor, image }] }],
  });
  for (const image of [picture, "", null]) {
    assert.throws(() => withImage(button, image), JSON.stringify(image));
  }
  assert.throws(() => withImage(imageLabel, { ...picture, value: "" }));
  assert.throws(() => withImage(imageLabel, { ...picture, mimeType: "video/mp4" }));
});

test("openPost preserves temporary image paths and rejects videos and numeric label IDs", () => {
  const files = [{ mimeType: "image", fileType: "file", value: "echoFile://tmp/本地.png" }];
  assert.deepEqual(decode(buildOpenPostParams({}, { files }).files), files);
  assert.throws(() => buildOpenPostParams({}, { files: [{ ...picture, mimeType: "video/mp4" }] }));
  assert.throws(() => buildOpenPostParams({}, { labels: [{ type: "spu", id: Number(spuId) }] }));
});

test("openPost omits unavailable appId and lets the host prompt for the island", () => {
  const blank = { getAccountInfoSync: () => ({ miniProgram: { appId: " " } }) };
  for (const qd of [{}, blank, { getAccountInfoSync() { throw new Error(); } }]) {
    const params = buildOpenPostParams(qd, { title: "草稿" });
    assert.ok(!Object.hasOwn(params, "appId"));
    assert.ok(!Object.hasOwn(params, "islandId"));
  }
  assert.throws(() => buildOpenPostParams({}, { islandId: "abc" }));
});

test("openPost keeps bizData as plain JSON with a page path and raw query string", () => {
  const bizData = { ShowTitle: "继续搭配", path: "/pages/view/index", query: "?id=1&from=post" };
  assert.deepEqual(JSON.parse(buildOpenPostParams({}, { bizData }).bizData), {
    ShowTitle: "继续搭配", path: "pages/view/index", query: "id=1&from=post",
  });
});

test("openPost enforces per-image limits, paired SPU fields and anchor bounds", () => {
  const build = anchor => buildOpenPostParams({}, { files: [{ ...picture, anchor }] });
  assert.doesNotThrow(() => build(Array(6).fill({ ...button, text: "🛒".repeat(15) })));
  assert.throws(() => build(Array(7).fill(button)));
  for (const changes of [
    { showType: "invalid" }, { text: "字".repeat(16) },
    { relatedType: "SPU" }, { relatedId: spuId }, { relatedType: "tag", relatedId: spuId },
    { position: position(0.9) },
  ]) {
    assert.throws(() => build([{ ...button, ...changes }]), JSON.stringify(changes));
  }
});

test("openPost success callbacks distinguish submission from dismissal, errors and launch only", () => {
  assert.equal(readOpenPostResult({ result: "success", event: "submit", errMsg: "openPost:ok", post_id: "123" }), "submitted");
  assert.equal(readOpenPostResult({ result: "cancel" }), "cancelled");
  assert.equal(readOpenPostResult({ errMsg: "openPost:cancel" }), "cancelled");
  assert.equal(readOpenPostResult({ result: "fail" }), "failed");
  assert.equal(readOpenPostResult({ errMsg: "openPost:loaderror" }), "failed");
  assert.equal(readOpenPostResult({ result: "success", errMsg: "openPost:fail" }), "failed");
  assert.equal(readOpenPostResult({ errMsg: "openPost:ok" }), "unknown");
  assert.equal(readOpenPostResult(undefined), "unknown");
});

const previewScript = fileURLToPath(new URL("../skills/qdmp-skill/scripts/preview-open-post.mjs", import.meta.url));
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const gif = "R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

function previewFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "open-post-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "主图.png"), Buffer.from(png, "base64"));
  writeFileSync(join(dir, "cover.gif"), Buffer.from(gif, "base64"));
  const run = (...args) => spawnSync(process.execPath, [previewScript, ...args], { cwd: dir, encoding: "utf8" });
  return { dir, run };
}

function readPreset(path) {
  const html = readFileSync(path, "utf8");
  const data = html.match(/<script id="preset" type="application\/json">(.*?)<\/script>/s)[1];
  assert.ok(!data.includes("<"));
  return JSON.parse(data);
}

test("offline preview embeds the original bytes and escapes sticker text without rewriting it", t => {
  const { dir, run } = previewFixture(t);
  const text = "样例</script>$&";
  const result = run("--image", "主图.png", "--cover", "cover.gif", "--text", text, "--out", "preview.html");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readPreset(join(dir, "preview.html")), {
    image: "data:image/png;base64," + png, cover: "data:image/gif;base64," + gif, type: "compare", text,
  });
});

test("offline preview preserves explicit layouts without adding a cover or text", t => {
  const { dir, run } = previewFixture(t);
  for (const type of ["imageLabel", "button", "both"]) {
    const output = join(dir, type + ".html");
    const result = run("--image", "主图.png", "--type", type, "--out", output);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readPreset(output), { image: "data:image/png;base64," + png, type });
  }
});

test("offline preview rejects non-images, invalid options and overwrites", t => {
  const { dir, run } = previewFixture(t);
  writeFileSync(join(dir, "fake.png"), "not an image despite the extension");
  const output = join(dir, "preview.html");
  for (const args of [
    ["--image", "fake.png"],
    ["--image", "主图.png", "--type", "button", "--cover", "cover.gif"],
    ["--image", "主图.png", "--type", "unknown"],
    ["--image", "主图.png", "--text", "图".repeat(16)],
  ]) {
    assert.equal(run(...args, "--out", output).status, 1);
    assert.ok(!existsSync(output));
  }
  writeFileSync(output, "existing");
  assert.equal(run("--image", "主图.png", "--out", output).status, 1);
  assert.equal(readFileSync(output, "utf8"), "existing");
});
