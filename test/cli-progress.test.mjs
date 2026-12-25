import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { ensureLatestCli } from "../skills/qdmp-skill/scripts/cli-update.mjs";

test("Skill bootstrap reports a slow registry check and first install before verification", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qdmp-bootstrap-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const lines = [];
  const cli = path.join(root, "qdmp-cli");
  const result = await ensureLatestCli({
    progress: line => lines.push(line),
    async runNpm([command]) {
      if (command === "root") return root;
      if (command === "view") {
        if (!fs.existsSync(cli)) {
          t.mock.timers.tick(1000);
          assert.match(lines.at(-1), /正在查询 npm 最新版本/);
        } else {
          assert.match(lines.at(-1), /正在校验/);
        }
        return '"2.0.0"';
      }
      assert.equal(command, "install");
      assert.match(lines.at(-1), /正在安装 2.0.0/);
      fs.mkdirSync(cli);
      fs.writeFileSync(path.join(cli, "package.json"), JSON.stringify({
        name: "qdmp-cli", version: "2.0.0", bin: { "qdmp-cli": "index.js" }
      }));
      fs.writeFileSync(path.join(cli, "index.js"), "");
    }
  });
  assert.equal(result.state, "updated");
  assert.match(lines.at(-1), /校验通过/);
});
