import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const root = new URL("../skills/qdmp-skill/", import.meta.url);
const read = file => readFileSync(new URL(file, root), "utf8");
const guide = read("knowledge/development-guide.md");

test("login uses the template loader and stops before sending unresolved credentials", async () => {
  const example = [...guide.matchAll(/```javascript\r?\n([\s\S]*?)\r?\n```/g)]
    .find(([, code]) => code.includes("export async function exchangeLoginCode"));
  assert.ok(example);
  const source = example[1]
    .replace("import config from './qdmp-runtime-config.cjs'", "const config = loadedConfig")
    .replace("export async function", "async function");
  for (const [appId, appSecret, valid] of [
    ["MixedCaseID", "resolved-test-value", true],
    [undefined, "resolved-test-value", false],
    ["MixedCaseID", "", false],
    ["MixedCaseID", "${QDMP_APP_SECRET}", false],
  ]) {
    const requests = [];
    const login = runInNewContext(source + "\nexchangeLoginCode('test-code')", {
      loadedConfig: Object.freeze({ appId, appSecret }), AbortSignal,
      async fetch(_url, { body }) {
        requests.push(JSON.parse(body));
        const data = { accessToken: "access", refreshToken: "refresh", openId: "user", expiresAt: 123 };
        return { ok: true, json: async () => ({ code: 0, data }) };
      },
    }, { timeout: 1000 });
    if (valid) {
      await login;
      assert.deepEqual(requests, [{ appId, appSecret, code: "test-code", grantType: "AUTHORIZATION_CODE" }]);
    } else {
      await assert.rejects(login, /服务端应用凭证未配置/);
      assert.equal(requests.length, 0);
    }
  }
});

test("both deployment paths require the template variable and offer no plaintext override", () => {
  const workflow = read("knowledge/project-workflows.md");
  for (const file of ["SKILL.md", "knowledge/api-guide.md", "knowledge/backend-production.md",
    "knowledge/development-guide.md", "knowledge/project-workflows.md", "knowledge/phone-authorization.md"]) {
    const text = read(file);
    assert.doesNotMatch(text, /process\.env\.QDMP_APP_|QDMP_APP_ID|appSecretWarning|--(?:ack-app-secret-warning|use-app-secret-env)|保留明文|获取缺少的 AppSecret/, file);
  }
  assert.match(workflow, /开发和正式环境.*仅前端操作跳过/);
  assert.match(workflow, /appSecret.*必须严格等于.*\$\{QDMP_APP_SECRET\}/);
  assert.match(workflow, /明文.*停止打包、上传和部署/);
});
