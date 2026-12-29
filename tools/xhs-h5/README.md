# 迁移测试工程与验收脚本

`fixtures/field-card-dom/` 保存「散步观察卡」的无迁移标记 HTML 和浏览器事件绑定。复制 `fixtures/field-card/` 的 `style.css` 与 `workflow.js`，再加入这两份文件即可形成完整回归输入。`fixtures/vanilla-draft/` 是普通 HTML＋JS，直接绑定 DOM 事件。

## 测试项目自动验收

`fixtures/acceptance/api-cases.json` 固定本期 41 项 API 的预期分类。运行同目录的 `run.mjs` 会按测试项目实际的 HTML、DOM 监听及 JS 生成目录版、ZIP 版和普通草稿页，对比扫描与生成结果，并驱动生成的业务代码验证宿主替身上的行为。

```sh
node fixtures/acceptance/run.mjs \
  --cli /path/to/qdmp-cli-worktree \
  --template /path/to/qdmp-taro-template \
  --output /path/to/new-acceptance-directory \
  --build
```

从仓库的 `tools/xhs-h5` 目录执行。在线模式读取固定摘要 CDN 规则，加入 `--rules <已核对原始规则文件>` 可离线重放。需要复用模板依赖时传 `--frontend-deps <node_modules>`，验收程序会先比较对应锁文件。自动化结果写入 `automated-coverage.json`，逐项记录 API、H5 事件和拦截证据。其中 `pendingCoverage` 记录对照场景、自动断言和真机状态。真实宿主效果见[验收报告](../../skills/qdmp-skill/migration/xhs-h5/coverage.md)。

从当前目录运行 `fixtures/acceptance/run.mjs`。设置 `QDMP_XHS_TEST_MONGO_URI` 可启用真实本地数据库测试，值为独立的 `mongodb://127.0.0.1:<port>`。测试创建和清理随机测试库。真实 MongoDB 测试由生成的「散步观察卡」工作流发起，通过本地后端执行。千岛宿主和换票端使用合成替身。加入 `--build` 验收 EMP 编译。结果分别记录于 `automated-coverage.json` 和 `cloud-mongodb-test.log`。

自动验收清单见 [API 用例](fixtures/acceptance/api-cases.json) 和 [运行入口](fixtures/acceptance/run.mjs)。

`saveFile` 修订 2 的指定目标移动用例保留阻塞，自动化记录为拦截通过。[阻塞用例定义](fixtures/acceptance/blocked-api-cases.mjs) · [业务回放用例](fixtures/acceptance/workflow-cases.mjs)
