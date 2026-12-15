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
  showType: "imageLabel", text: "查看商品🛒",
  relatedType: "SPU", relatedId: spuId, position: position(0.75),
};

test("openPost preserves both anchors, Unicode and long IDs while encoding only files and labels", () => {
  const qd = { getAccountInfoSync: () => ({ miniProgram: { appId: "current" } }) };
  const icon = { ...picture, value: "https://example.com/app-icon.jpg" };
  const files = [{ ...picture, anchor: [{ ...button, image: icon }, imageLabel] }];
  const labels = [{ id: spuId, type: "spu" }, { id: "1888802", type: "tag" }];
  const bizData = { ShowTitle: "查看详情", path: "pages/view/index", query: "id=" + spuId };
  const fields = { islandId: "300358", title: "我的收藏", content: "第一行\n第二行🎉" };
  const input = { ...fields, files, labels, bizData };
  const params = buildOpenPostParams(qd, structuredClone(input));
  const decodedFiles = decode(params.files);
  const [decodedButton, decodedLabel] = decodedFiles[0].anchor;
  assert.deepEqual(decodedButton.image, icon);
  assert.ok(!Object.hasOwn(decodedLabel, "image"));
  assert.deepEqual({
    ...params, files: decodedFiles, labels: decode(params.labels), bizData: JSON.parse(params.bizData),
  }, { ...input, appId: "current" });
});

test("openPost preserves a river draft with a linkless SPU dot and rejects a product URL on that dot", () => {
  const dot = { ...imageLabel, text: "21140 鸡舍" };
  const detail = {
    ...button, text: "查看河湾木屋",
    link: "https://qiandao.com/miniapp?appId=demo&path=pages/detail/index&query=id%3Driver",
  };
  const files = [{ mimeType: "image/jpeg", fileType: "file", value: "echoFile://tmp/river.jpg", anchor: [dot, detail] }];
  const labels = [{ id: spuId, type: "spu" }];
  const bizData = { ShowTitle: "查看河湾木屋", path: "pages/detail/index", query: "id=river" };
  const draft = { files, labels, bizData };
  const params = buildOpenPostParams({}, structuredClone(draft));
  assert.deepEqual(decode(params.files), files);
  assert.deepEqual(decode(params.labels), labels);
  assert.deepEqual(JSON.parse(params.bizData), bizData);

  const invalid = structuredClone(draft);
  invalid.files[0].anchor[0].link = "https://qiandao.com/spu?id=" + spuId;
  assert.throws(() => buildOpenPostParams({}, invalid), /imageLabel.*link/);
});

test("openPost requires a button link even when the button has an SPU association", () => {
  for (const link of [undefined, "", "  "]) {
    for (const anchor of [button, { ...button, relatedType: "SPU", relatedId: spuId }]) {
      const files = [{ ...picture, anchor: [{ ...anchor, link }] }];
      assert.throws(() => buildOpenPostParams({}, { files }));
    }
  }
});

test("openPost validates miniapp links for both buttons and SPU dots", () => {
  for (const anchor of [button, imageLabel]) {
    const build = link => buildOpenPostParams({}, { files: [{ ...picture, anchor: [{ ...anchor, link }] }] });
    for (const link of [
      button.link,
      "https://dev-qiandao.com/miniapp?appId=other-app&path=pages/item/index",
      "https://qiandao.com/miniapp?path=pages%2Fdetail&appId=other-app&query=id%3Driver%26from%3Dpost",
    ]) {
      assert.equal(decode(build(link).files)[0].anchor[0].link, link);
    }
    for (const link of [
      null, 123,
      "https://qiandao.com/spu?id=" + spuId,
      "http://qiandao.com/miniapp?appId=demo",
      "https://qiandao.com.example.com/miniapp?appId=demo",
      "https://qiandao.com/miniapp/extra?appId=demo",
      "https://qiandao.com/miniapp?path=pages/detail/index",
      "https://qiandao.com/miniapp?appId=",
      "https://qiandao.com/miniapp?appId=other.app",
      button.link + "&appId=other",
      button.link + "&path=../detail",
      button.link + "&query=%ZZ",
      button.link + "#detail",
    ]) {
      assert.throws(() => build(link), anchor.showType + " " + link);
    }
  }
});

test("openPost accepts a button with a temporary image or no image and validates supplied images", () => {
  const build = anchor => buildOpenPostParams({}, { files: [{ ...picture, anchor: [anchor] }] });
  const local = { mimeType: "image/png", fileType: "file", value: "echoFile://tmp/图标.png" };
  for (const anchor of [button, { ...button, image: local }]) {
    assert.deepEqual(decode(build(structuredClone(anchor)).files)[0].anchor[0], anchor);
  }
  for (const image of [
    null, "", picture.value, { ...picture, value: "" },
    { ...picture, mimeType: "video/mp4" }, { ...picture, fileType: "unknown" },
  ]) {
    assert.throws(() => build({ ...button, image }), JSON.stringify(image));
  }
});

test("openPost rejects image on imageLabel even for a valid image", () => {
  for (const image of [picture, "", null, {}]) {
    const files = [{ ...picture, anchor: [{ ...imageLabel, image }] }];
    assert.throws(() => buildOpenPostParams({}, { files }), JSON.stringify(image));
  }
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
    { relatedType: "SPU", relatedId: "0" }, { relatedType: "SPU", relatedId: "abc" },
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
const webp = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";

function previewFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "open-post-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "主图.png"), Buffer.from(png, "base64"));
  writeFileSync(join(dir, "cover.gif"), Buffer.from(gif, "base64"));
  writeFileSync(join(dir, "icon.webp"), Buffer.from(webp, "base64"));
  const run = (...args) => spawnSync(process.execPath, [previewScript, ...args], { cwd: dir, encoding: "utf8" });
  return { dir, run };
}

function readPreset(path) {
  const html = readFileSync(path, "utf8");
  const data = html.match(/<script id="preset" type="application\/json">(.*?)<\/script>/s)[1];
  assert.ok(!data.includes("<"));
  return JSON.parse(data);
}

test("offline preview embeds the original bytes and escapes button text without rewriting it", t => {
  const { dir, run } = previewFixture(t);
  const text = "样例</script>$&";
  const result = run("--image", "主图.png", "--app-icon", "cover.gif", "--text", text, "--out", "preview.html");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readPreset(join(dir, "preview.html")), {
    image: "data:image/png;base64," + png, appIcon: "data:image/gif;base64," + gif, type: "compare", text,
  });
});

test("offline preview only embeds a button icon and never reuses an old SPU cover", t => {
  const { dir, run } = previewFixture(t);
  const appIcon = "data:image/webp;base64," + webp;
  const text = "做同款";
  for (const [type, args, expected] of [
    ["button", ["--app-icon", "icon.webp"], { appIcon, text }],
    ["imageLabel", ["--cover", "cover.gif"], {}],
    ["compare", ["--cover", "cover.gif", "--app-icon", "icon.webp"], { appIcon, text }],
    ["both", ["--app-icon", "icon.webp"], { appIcon, text }],
  ]) {
    const output = join(dir, type + ".html");
    const result = run("--image", "主图.png", "--type", type, "--text", text, ...args, "--out", output);
    assert.equal(result.status, 0, result.stderr);
    if (args.includes("--cover")) assert.match(result.stderr, /--cover/);
    assert.deepEqual(readPreset(output), { image: "data:image/png;base64," + png, type, ...expected });
  }
});

test("offline preview maps imageLabel to a dot and button to a caption with an arrow", t => {
  const { dir, run } = previewFixture(t);
  const result = run("--image", "主图.png", "--out", "preview.html");
  assert.equal(result.status, 0, result.stderr);
  const html = readFileSync(join(dir, "preview.html"), "utf8");
  const templates = new Map();
  for (const [, id, body] of html.matchAll(/<template\b[^>]*\bid="([^"]+)"[^>]*>(.*?)<\/template>/gs)) {
    templates.set(id, body);
  }
  const dot = templates.get("imageLabel");
  const sticker = templates.get("button");
  assert.ok(dot && sticker, "Missing imageLabel or button template");
  assert.match(dot, /<span\b[^>]*class="[^"]*\bdot\b/);
  assert.doesNotMatch(dot, /<img\b/);
  assert.match(sticker, /<span\b[^>]*class="[^"]*\bsticker\b/);
  assert.match(sticker, /<span\b[^>]*class="[^"]*\btitle\b/);
  assert.match(sticker, /<svg\b[^>]*class="[^"]*\barrow\b/);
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
    ["--image", "主图.png", "--app-icon", "fake.png"],
    ["--image", "主图.png", "--type", "imageLabel", "--app-icon", "icon.webp"],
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
