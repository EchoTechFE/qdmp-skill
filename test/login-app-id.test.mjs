import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const guide = readFileSync(new URL("../skills/qdmp-skill/knowledge/development-guide.md", import.meta.url), "utf8");
const example = [...guide.matchAll(/```(?:javascript|js)\r?\n([\s\S]*?)\r?\n```/g)]
  .find(([, source]) => source.includes("export async function exchangeLoginCode"));

test("login example preserves the configured AppID and never falls back to the deployment ID", async () => {
  assert.ok(example, "Missing exchangeLoginCode example in development-guide.md");
  // Supply the CLI helper's resolved config in memory without reading any local credentials.
  const source = example[1]
    .replace(/import config from ['"]\.\/qdmp-runtime-config\.cjs['"];?/, "const config = runtimeConfig")
    .replace("export async function", "async function");
  const env = { QDMP_APP_ID: "echomixed123", QDMP_APP_SECRET: "test-secret" };
  for (const [appId, appSecret, valid] of [
    ["echoMiXeD123", env.QDMP_APP_SECRET, true],
    ["echolower456", env.QDMP_APP_SECRET, true],
    [undefined, env.QDMP_APP_SECRET, false],
    ["echoMiXeD123", "", false],
    ["echoMiXeD123", "${QDMP_APP_SECRET}", false],
  ]) {
    const requests = [];
    const login = runInNewContext(source + "\nexchangeLoginCode('test-code')", {
      process: { env }, AbortSignal,
      runtimeConfig: Object.freeze({ appId, appSecret }),
      async fetch(_url, { body }) {
        requests.push(JSON.parse(body));
        const data = { accessToken: "access", refreshToken: "refresh", openId: "user", expiresAt: 123 };
        return { ok: true, json: async () => ({ code: 0, data }) };
      },
    }, { timeout: 1000 });
    if (!valid) {
      await assert.rejects(login, /服务端应用凭证未配置/);
      assert.equal(requests.length, 0);
    } else {
      await login;
      assert.deepEqual(requests, [{ appId, appSecret, code: "test-code", grantType: "AUTHORIZATION_CODE" }]);
    }
  }
});
