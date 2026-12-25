// Kept in sync with qdmp-cli/utils/cliUpdate.mjs for bootstrapping older CLIs.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const registry = "https://registry.npmjs.org/";
const packageSpec = "qdmp-cli@latest";
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const execute = promisify(execFile);

async function npm(args, timeout) {
  const bin = path.dirname(process.execPath);
  const windows = process.platform === "win32";
  const executable = windows ? process.execPath : path.join(bin, "npm");
  const entry = windows ? path.join(bin, "node_modules/npm/bin/npm-cli.js") : real(executable);
  const javascript = entry?.endsWith(".js");
  const pending = execute(javascript ? process.execPath : executable, [...(javascript ? [entry] : []), ...args], {
    cwd: os.tmpdir(),
    encoding: "utf8",
    windowsHide: true,
    timeout,
  });
  pending.child.stdin?.end();
  try {
    const { stdout } = await pending;
    return stdout.trim();
  } catch (error) {
    // execFile errors can include arbitrary registry text or local paths.
    const reason = error.killed ? "超时或被中断" :
      /^(?:E[A-Z0-9_]{1,32}|[0-9]{1,3})$/.test(error.code) ? error.code : "执行异常";
    throw new Error(`npm ${args[0]} 失败（${reason}）`);
  }
}

function real(file) {
  try { return fs.realpathSync(file); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}

function installedVersion(root) {
  const manifest = path.join(root, "package.json");
  if (!fs.existsSync(manifest)) return undefined;
  const { name, version, bin } = JSON.parse(fs.readFileSync(manifest, "utf8"));
  if (name !== "qdmp-cli" || typeof version !== "string" || bin?.["qdmp-cli"] !== "index.js") {
    throw new Error("无法确认当前 npm 全局目录中的 qdmp-cli 安装");
  }
  return version;
}

// Check both public commands. IDE terminals can prepend workspace shims,
// npx or a different Node prefix. Never replace those files or edit PATH.
export function globalCommandsSelected(entry, search = process.env.PATH ?? "") {
  const windows = process.platform === "win32";
  return ["qdmp-cli", "qdmp"].every(name => {
    for (const dir of search.split(path.delimiter).filter(Boolean)) {
      for (const ext of windows ? [".exe", ".bat", ".cmd", ".ps1"] : [""]) {
        const file = path.resolve(dir, name + ext);
        if (!fs.existsSync(file)) continue;
        if (!windows) {
          try { fs.accessSync(file, fs.constants.X_OK); } catch { continue; }
          return real(file) === real(entry);
        }
        return ext === ".cmd" && real(dir) === real(path.resolve(entry, "../../.."))
          && /[\\/]node_modules[\\/]qdmp-cli[\\/]index\.js/i.test(fs.readFileSync(file, "utf8"));
      }
    }
    return false;
  });
}

// Only retire dedicated, unpinned npm exec caches under the current user's
// cache. Never remove project installs, other global prefixes or shared caches.
export function pruneCliCache(cache, current, runningRoot) {
  const removed = [];
  if (!stable.test(current) || !path.isAbsolute(cache)) return removed;
  const base = path.join(cache, "_npx");
  if (!fs.existsSync(base) || real(base) !== base) return removed;
  for (const spec of ["qdmp-cli", packageSpec]) {
    const hash = createHash("sha512").update(spec).digest("hex").slice(0, 16);
    const dir = path.join(base, hash);
    const root = path.join(dir, "node_modules", "qdmp-cli");
    try {
      if (!fs.existsSync(root) || real(root) !== root || root === runningRoot ||
          fs.existsSync(path.join(dir, ".in_use"))) continue;
      const pkg = JSON.parse(fs.readFileSync(path.join(dir,"package.json"),"utf8"));
      if (Object.keys(pkg.dependencies ?? {}).length !== 1 ||
          !Object.hasOwn(pkg.dependencies, "qdmp-cli") ||
          pkg._npx?.packages?.[0] !== spec ||
          pkg._npx.packages.length !== 1) continue;
      if (fs.readdirSync(dir).some(f => !["node_modules","package.json","package-lock.json"].includes(f))) continue;
      const old = installedVersion(root);
      if (!stable.test(old)) continue;
      const delta = old.split(".").map((v,i)=>BigInt(v)-BigInt(current.split(".")[i])).find(n=>n!==0n);
      if (delta === undefined || delta >= 0n) continue;
      if (real(root) !== root || fs.existsSync(path.join(dir, ".in_use")) ||
          fs.existsSync(path.join(dir, "concurrency.lock"))) continue;
      fs.rmSync(dir, {recursive:true});
      removed.push(hash);
    } catch { /* A busy or malformed cache cannot block an upgrade. */ }
  }
  return removed;
}

export function cleanGlobalCliCache(version, runningRoot) {
  try {
    const cache = process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA, "npm-cache") : path.join(os.homedir(), ".npm");
    const relative = path.relative(os.homedir(), cache);
    if (relative && relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative))
      return pruneCliCache(cache, version, runningRoot);
  } catch { /* Cache cleanup is optional. */ }
  return [];
}

// Codex captures pipes as well as terminals. Use plain stderr lines, never
// terminal cursor controls, npm output, or progress on the JSON channel.
export async function ensureLatestCli({ runningRoot, runNpm = npm, progress = console.error } = {}) {
  const start = performance.now();
  let stage = "正在检查全局安装";
  let visible = false;
  let timer;
  const show = () => {
    clearTimeout(timer);
    visible = true;
    const seconds = Math.floor((performance.now() - start) / 1000);
    progress(`[qdmp-cli] ${stage}（已用 ${seconds} 秒）`);
    timer = setTimeout(show, 5000);
  };
  const change = (message, immediate = false) => {
    stage = message;
    if (visible || immediate) show();
  };
  // Keep fast no-op checks quiet. Show installs immediately, even on a pipe.
  timer = setTimeout(show, 1000);
  try {
    const result = await update(runningRoot, runNpm, change);
    if (visible) {
      if (result.state === "updated") progress(`[qdmp-cli] 已更新至 ${result.version}，校验通过`);
      else if (result.state === "current") progress(`[qdmp-cli] ${result.version} 已是最新版本`);
      else progress("[qdmp-cli] 当前入口不属于全局安装，跳过更新");
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

async function update(runningRoot, runNpm, change) {
  const globalRoot = await runNpm(["root", "--global"], 10_000);
  if (!path.isAbsolute(globalRoot)) throw new Error("无法确定 npm 全局安装目录");
  const root = path.join(globalRoot, "qdmp-cli");
  const entry = path.join(root, "index.js");
  const finish = result => {
    if (!fs.statSync(entry).isFile() || real(entry) !== path.join(real(root), "index.js")) throw new Error("无法核验全局 CLI 入口");
    if (runNpm === npm) cleanGlobalCliCache(result.version, runningRoot);
    return result;
  };
  if (runningRoot && real(root) !== real(runningRoot)) return { state: "unmanaged" };
  if (fs.existsSync(root) && fs.lstatSync(root).isSymbolicLink()) {
    throw new Error("当前 qdmp-cli 通过链接安装，请通过原渠道更新");
  }

  const online = [`--registry=${registry}`, "--prefer-online", "--offline=false", "--fetch-retries=0", "--fetch-timeout=15000"];
  const getLatest = async () => {
    // A fresh cache prevents npm from falling back to stale registry metadata.
    const cache = fs.mkdtempSync(path.join(os.tmpdir(), "qdmp-cli-latest-"));
    try {
      const raw = await runNpm(["view", packageSpec, "version", "--json", ...online, `--cache=${cache}`], 20_000);
      let value;
      try { value = JSON.parse(raw); }
      catch { throw new Error("npm latest 未返回有效的 JSON"); }
      const version = Array.isArray(value) && value.length === 1 ? value[0] : value;
      if (typeof version !== "string" || !stable.test(version)) throw new Error("npm latest 未返回有效的正式版本");
      return version;
    } finally {
      fs.rmSync(cache, { recursive: true, force: true });
    }
  };
  const lock = path.join(globalRoot, ".qdmp-cli-update.lock");
  const locked = () => new Error(`qdmp-cli 更新锁已存在，请等待其他更新完成。若上次更新异常退出，请确认后移除 ${lock}`);
  if (fs.existsSync(lock)) throw locked();
  const before = installedVersion(root);
  change("正在查询 npm 最新版本");
  const latest = await getLatest();
  if (before === latest) {
    if (fs.existsSync(lock)) throw locked();
    if (!fs.existsSync(entry)) throw new Error("qdmp-cli 安装缺少入口，请重新安装 qdmp-cli@latest");
    return finish({ state: "current", version: before, latest, entry });
  }

  fs.mkdirSync(globalRoot, { recursive: true });
  try { fs.mkdirSync(lock); }
  catch (error) {
    if (error.code === "EEXIST") throw locked();
    throw error;
  }
  try {
    const current = installedVersion(root);
    if (current !== latest) {
      const action = current && stable.test(current) ? `正在更新 ${current} → ${latest}` : `正在安装 ${latest}`;
      change(action, true);
      await runNpm(["install", "--global", packageSpec, "--include=optional", "--engine-strict", ...online], 180_000);
    }
    const version = installedVersion(root);
    change("正在校验全局入口和 npm 最新版本", true);
    const published = await getLatest();
    if (version !== published || !fs.existsSync(entry)) {
      throw new Error("更新后的 qdmp-cli 未达到 npm latest，请重试");
    }
    return finish({ state: "updated", version, latest: published, entry });
  } finally {
    fs.rmdirSync(lock);
  }
}
