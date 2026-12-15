import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { buildOpenPostParams, readOpenPostResult } from "../skills/qdmp-skill/assets/open-post.mjs";

const spuId = "1035310528576136310";
const spuLink = "https://qiandao.com/spu?id=" + spuId;
const decode = value => JSON.parse(Buffer.from(value, "base64").toString("utf8"));
const picture = { mimeType: "image/jpeg", fileType: "url", value: "https://example.com/post.jpg" };
const position = x => ({ deltaAngle: 0, centerPointRatio: { x, y: 0.5 }, sizeRatio: { width: 0.3, height: 0.1 } });
const button = {
  showType: "button", text: "做同款✨", link: "https://qiandao.com/miniapp?appId=demo",
  position: position(0.25),
};
const imageLabel = {
  showType: "imageLabel", text: "查看商品🛒", link: spuLink,
  relatedType: "SPU", relatedId: spuId, position: position(0.75),
};

function buildAnchors(...anchor) {
  return buildOpenPostParams({}, { files: [{ ...picture, anchor }] });
}

function assertAnchorsPreserved(...anchors) {
  const params = buildAnchors(...structuredClone(anchors));
  assert.deepEqual(decode(params.files)[0].anchor, anchors);
}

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

test("openPost preserves a river draft with no anchors, either anchor alone or both together", () => {
  const dot = { ...imageLabel, text: "21140 鸡舍" };
  const detail = {
    ...button, text: "查看河湾木屋",
    link: "https://qiandao.com/miniapp?appId=demo&path=pages/detail/index&query=id%3Driver",
  };
  const labels = [{ id: spuId, type: "spu" }];
  const bizData = { ShowTitle: "查看河湾木屋", path: "pages/detail/index", query: "id=river" };
  for (const anchor of [[], [dot], [detail], [dot, detail]]) {
    const files = [{ mimeType: "image/jpeg", fileType: "file", value: "echoFile://tmp/river.jpg", anchor }];
    const params = buildOpenPostParams({}, structuredClone({ files, labels, bizData }));
    assert.deepEqual(decode(params.files), files);
    assert.deepEqual(decode(params.labels), labels);
    assert.deepEqual(JSON.parse(params.bizData), bizData);
  }
});

test("openPost bridge guide example builds working SPU and miniapp anchors", () => {
  const guide = readFileSync(new URL("../skills/qdmp-skill/knowledge/bridge-api-guide.md", import.meta.url), "utf8");
  const example = guide.match(/```js\s+(function openOutfitDraft\b[\s\S]*?)\n```/);
  assert.ok(example, "Missing openOutfitDraft example in bridge-api-guide.md");
  const input = { posterUrl: picture.value, spuId, targetAppId: "demo", patternId: "river" };
  let draft;
  runInNewContext(example[1] + "\nopenOutfitDraft(input, () => {})", {
    input, openPublisher(value) { draft = value; },
  }, { timeout: 1000 });
  const params = buildOpenPostParams({}, draft);
  const anchors = decode(params.files)[0].anchor;
  assert.equal(anchors.length, 2);
  const [dot, detail] = anchors;
  assert.equal(dot.showType, "imageLabel");
  assert.equal(dot.relatedType, "SPU");
  assert.equal(dot.relatedId, spuId);
  assert.equal(dot.link, spuLink);
  assert.equal(detail.showType, "button");
  const url = new URL(detail.link);
  assert.equal(url.origin + url.pathname, "https://qiandao.com/miniapp");
  assert.equal(url.searchParams.get("appId"), input.targetAppId);
  assert.ok(url.searchParams.get("path"));
  assert.equal(url.searchParams.get("query"), "patternId=" + input.patternId);
  assert.equal(JSON.parse(params.bizData).query, "patternId=" + input.patternId);
});

test("openPost requires a nonempty link for either style with or without an SPU", () => {
  for (const showType of ["imageLabel", "button"]) {
    for (const anchor of [button, imageLabel]) {
      for (const link of [undefined, null, 123, "", "  "]) {
        assert.throws(() => buildAnchors({ ...anchor, showType, link }));
      }
    }
  }
});

test("openPost matches SPU links to the exact string ID regardless of display style", () => {
  for (const showType of ["imageLabel", "button"]) {
    const anchor = { ...imageLabel, showType };
    assertAnchorsPreserved(
      anchor,
      { ...anchor, link: "https://dev-qiandao.com/spu?id=" + spuId },
      { ...anchor, link: "https://qiandao.com/spu/detail?id=" + spuId },
    );
    for (const link of [
      button.link,
      "https://qiandao.com/spu",
      "https://qiandao.com/spu?id=",
      "https://qiandao.com/spu?id=" + (BigInt(spuId) + 1n),
      "https://qiandao.com/spuish?id=" + spuId,
      "https://qiandao.com/spu/../detail?id=" + spuId,
      "https://example.com/spu?id=" + spuId,
      "http://qiandao.com/spu?id=" + spuId,
      spuLink + "&id=" + spuId,
      spuLink + "&redirect=pages/detail",
      spuLink + "#detail",
    ]) {
      assert.throws(() => buildAnchors({ ...anchor, link }), showType + " " + link);
    }
  }
});

test("openPost validates miniapp links on either style without an SPU", () => {
  for (const showType of ["imageLabel", "button"]) {
    const anchor = { ...button, showType };
    for (const link of [
      button.link,
      "https://dev-qiandao.com/miniapp?appId=other-app&path=pages/item/index",
      "https://qiandao.com/miniapp?path=pages%2Fdetail&appId=other-app&query=id%3Driver%26from%3Dpost",
    ]) {
      assertAnchorsPreserved({ ...anchor, link });
    }
    for (const link of [
      spuLink,
      "http://qiandao.com/miniapp?appId=demo",
      "https://qiandao.com.example.com/miniapp?appId=demo",
      "https://qiandao.com/miniapp/extra?appId=demo",
      "https://qiandao.com/miniapp?path=pages/detail/index",
      "https://qiandao.com/miniapp?appId=",
      "https://qiandao.com/miniapp?appId=other.app",
      button.link + "&appId=other",
      button.link + "&path=../detail",
      button.link + "&path=pages/index&path=pages/detail",
      button.link + "&redirect=pages/detail",
      button.link + "&query=redirect%3Dpages%2Fdetail",
      button.link + "&query=%ZZ",
      button.link + "#detail",
    ]) {
      assert.throws(() => buildAnchors({ ...anchor, link }), showType + " " + link);
    }
  }
});

test("openPost validates optional images for both display styles", () => {
  const local = { mimeType: "image/png", fileType: "file", value: "echoFile://tmp/图标.png" };
  for (const anchor of [button, imageLabel]) {
    assertAnchorsPreserved(anchor, { ...anchor, image: local }, { ...anchor, image: picture });
    for (const image of [
      null, "", picture.value, { ...picture, value: "" },
      { ...picture, mimeType: "video/mp4" }, { ...picture, fileType: "unknown" },
    ]) {
      assert.throws(() => buildAnchors({ ...anchor, image }), JSON.stringify(image));
    }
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

test("openPost requires paired SPU fields and a positive string ID", () => {
  for (const changes of [
    { relatedType: undefined }, { relatedId: undefined }, { relatedType: "tag" },
  ]) {
    assert.throws(() => buildAnchors({ ...imageLabel, ...changes }), JSON.stringify(changes));
  }
  for (const relatedId of [123, "", "0", "-1", "abc"]) {
    const link = "https://qiandao.com/spu?id=" + relatedId;
    assert.throws(() => buildAnchors({ ...imageLabel, relatedId, link }), JSON.stringify(relatedId));
  }
  for (const changes of [{ relatedType: "SPU" }, { relatedId: spuId }]) {
    assert.throws(() => buildAnchors({ ...button, ...changes }));
  }
});

test("openPost enforces per-image limits, display style and optional text length", () => {
  assert.doesNotThrow(() => buildAnchors(...Array(6).fill({ ...button, text: "🛒".repeat(15) })));
  assert.throws(() => buildAnchors(...Array(7).fill(button)));
  for (const changes of [{ showType: "invalid" }, { text: "字".repeat(16) }, { text: 123 }]) {
    assert.throws(() => buildAnchors({ ...button, ...changes }));
  }
});

test("openPost requires a center but accepts anchors without text, size or angle", () => {
  const centerPointRatio = { x: 0.5, y: 0.5 };
  assertAnchorsPreserved(
    { showType: "button", link: button.link, position: { centerPointRatio } },
    { showType: "imageLabel", relatedType: "SPU", relatedId: spuId, link: spuLink, position: { centerPointRatio } },
  );
  for (const invalid of [
    undefined, null, {}, { sizeRatio: button.position.sizeRatio },
    { centerPointRatio: { x: 0.5 } }, { centerPointRatio: { x: -0.01, y: 0.5 } },
    { centerPointRatio: { x: 0.5, y: 1.01 } }, { centerPointRatio: { x: 0.5, y: NaN } },
    { centerPointRatio, sizeRatio: { width: 0, height: 0.1 } }, position(0.9),
    { centerPointRatio, deltaAngle: "0" }, { centerPointRatio, deltaAngle: Infinity },
  ]) {
    assert.throws(() => buildAnchors({ ...button, position: invalid }), JSON.stringify(invalid));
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

test("openPost recognizes iOS submission without result and prioritizes cancellation and errors", () => {
  const submitted = { event: "submit", post_id: "123", errMsg: "openPost:ok" };
  assert.equal(readOpenPostResult(submitted), "submitted");
  assert.equal(readOpenPostResult({ event: "submit", post_id: "123" }), "submitted");
  assert.equal(readOpenPostResult({ event: "submit", errMsg: "openPost:ok" }), "unknown");
  assert.equal(readOpenPostResult({ ...submitted, post_id: " " }), "unknown");
  assert.equal(readOpenPostResult({ ...submitted, event: "cancel" }), "cancelled");
  assert.equal(readOpenPostResult({ ...submitted, result: "cancel" }), "cancelled");
  assert.equal(readOpenPostResult({ ...submitted, errMsg: "openPost:cancel" }), "cancelled");
  assert.equal(readOpenPostResult({ ...submitted, event: "fail" }), "failed");
  assert.equal(readOpenPostResult({ ...submitted, result: "fail" }), "failed");
  assert.equal(readOpenPostResult({ ...submitted, errMsg: "openPost:fail" }), "failed");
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
