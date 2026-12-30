# 后端运行契约与正式发布

Agent 负责识别范围、补齐配置和上线验收。CLI 执行构建、打包和正式发布。全栈发布先验收后端，再处理前端。按 [项目形态和范围](./project-workflows.md#流程四打包部署) 分流。

## 初始化与配置

旧项目先按 [旧项目迁移](./project-workflows.md#旧项目强制迁移) 处理。已有纯前端项目明确需要新增后端时，在项目根目录执行 `qdmp-cli backend init --runtime go --json`，保留已有后端实现。生产后端 ZIP 上传和部署使用 CLI 0.1.41 或更新的稳定版，通过 Skill 的 `scripts/check-cli.mjs` 核对 npm 最新版，再用帮助核对本次所需的 `backend upload` 或 `backend deploy` 命令。

后端发布支持 Go 和 Node.js 22。Go 使用 1.24 或更新版本，并按项目的单入口契约验证。Node 使用 Node 22 和下文的配置加载契约。其他 runtime 的发布限制单独报告，保留现有业务语言。

### 凭据引导与自动写入

先按[部署预检与确认](./project-workflows.md#部署预检与确认)核对生产登录、应用和权限。CLI 复用已有配置，并按需自动补齐。对话只报告配置状态、阻塞和需要用户确认的动作。缺少应用身份时引导提供 AppID，凭据相关阻塞沿用预检的状态分流。

全栈模板的应用凭据来自项目根目录 `qdmp-config.json`。以下仅列出相关字段，修改时保留其余配置。

```json
{
  "appId": "exampleAppId",
  "appSecret": "${QDMP_APP_SECRET}"
}
```

- 将 `appId` 换成平台分配的 AppID，保留原始大小写，不从域名或部署资源名推导。
- `appSecret` 只允许模板变量 `${QDMP_APP_SECRET}`。不向用户索取真实密钥，也不调用密钥查询接口。打包、上传和部署前均执行[模板变量检查](./project-workflows.md#后端应用凭据检查)。
- 业务代码读取模板加载后的配置。Go 使用 `cfg.AppID`、`cfg.AppSecret`，Node 使用 `config.appId`、`config.appSecret`，开发 Runtime 使用 `c.env.binding` 中的同名字段。缺少凭据或变量未解析时停止换票，不把占位符发给平台。

自有数据库沿用现有驱动、连接和就绪检查，CLI 使用 `databaseProvider=external` 标记数据源。无需数据库使用 `none`。托管 MongoDB 优先复用已有配置，缺失时按[部署预检与确认](./project-workflows.md#部署预检与确认)先只读查询实例状态，再处理需要授权的开通或凭据操作。仅有 Schema 定义、模板依赖或可选 Ping 时保持原数据源判断。

主配置由 CLI 保存，保留既有变量和未知字段。写入私密值前校验 Git 跟踪和忽略状态，权限为 `0600`。平台返回的秘密、完整连接 URI 和配置文件内容仅供程序内部使用。

`variables` 是后端专用 JSON 对象，由业务代码显式读取。大整数用字符串表示。前端只使用公开配置。

### Node 配置加载与运行契约

Node 后端使用 `runtime: "nodejs22"`，保留 CommonJS / ESM 业务实现。要求 `backend/package.json` 的 `main="index.js"`、`scripts.start="node index.js"`，存在一致的 `package-lock.json`；使用构建工具时，入口加载本次生成的产物。Go 的工具链、注入声明和 `backend-template.json` 不作为 Node 门禁。

无秘密的 `backend/qdmp-runtime-config.cjs` 契约由 CLI 维护，可在本次后端适配时加入源码；单独迁移前端不自动生成它。接入示例：

```js
// CommonJS
const config = require('./qdmp-runtime-config.cjs')
const serviceMode = config.variables?.serviceMode
```

```js
// ESM
import config from './qdmp-runtime-config.cjs'
const serviceMode = config.variables?.serviceMode
```

helper 导出配置对象：生产优先读取同目录 `.qdmp-runtime-config.json`，本地回退根 `../qdmp-config.json`。生产 JSON 由打包器在私有 staging 生成，源工作区不得有已填值的该文件，也不得复制到 frontend。Node 业务需要显式接入 helper；CLI 不通过 preload 或正则替换任意业务代码来伪装接入。原私有配置提取后，Agent 还须处理旧读取引用并保留可恢复副本。

端口 8080、健康/就绪检查、依赖初始化和优雅退出按现有 Node 业务实现验证。对于新补齐的健康路由可使用 `/healthz`、`/readyz`，已有路由按真实契约验收，不仅凭文件存在或字符串引用报告可运行。

### 配置优先级与前端兼容

`qdmp-config.json` 是项目主配置。Agent 修改目标应用身份后重新构建；前端只使用公开配置。发现主配置无效或目标环境 AppID 缺失，先补齐该环境配置。直接调用原生 Taro 命令需要预先导出公开字段时，可用 `qdmp-cli config sync --json`。

## 构建与内部归档校验

先运行对应 runtime 的业务测试。Go 测试在 `backend/` 运行 `go test ./...`。只检查构建时用 `qdmp-cli backend package --json`；已授权部署时直接执行下一节的命令。打包结果含私有运行配置，按秘密制品处理。使用 CLI 生成归档，源码中不得写入凭据。已有归档在源码或配置变化后须重新打包。

## 正式发布与 master 合并

发布前读取 [后端 MCP 与归档上传契约](../references/backend-mcp.md)。后端归档上传和 MCP 调用由 CLI 使用生产开放平台登录 JWT 完成。归档必须支持运行时解析模板变量，禁止将真实 AppSecret 打入归档。收到 `auth_required` 时，按[对话登录](./agent-login.md)执行 `qdmp-cli login --agent --env prod`，登录成功后重试原命令。

普通前端上传使用 `qdmp-cli upload`。仅上传后端 ZIP 时用 `qdmp-cli backend package --json` 生成归档和 SHA-256，再按[归档上传](../references/backend-mcp.md#归档上传)调用 `qdmp-cli backend upload`。收到 `uploaded=true` 后报告上传结果。正式后端部署使用 `qdmp-cli backend deploy`，继续核对 Pipeline 和运行版本。

### 自动部署命令

同一 AppID 必须由单一发布者串行操作，从上传到 publish 完成期间不允许其他 Agent、进程、机器或用户同时上传/发版。正式版本上传和可选审查使用的 `temp-diff` 都是远端共享状态，现有 API 没有分布式锁，也不返回可绑定远端上传字节的 hash。无法确定单发布者时先协调串行窗口，不把 CLI 的 Pipeline 冲突检查当成跨机器发布锁。

Agent 根据本次改动填写 `--description`。CLI 默认选择版本，用户指定版本时传入 `--version`。

用户已明确授权当前目标和范围的正式部署时，在项目根目录执行：

```bash
qdmp-cli backend deploy --description "<本次说明>" --json
```

默认使用当前代码直接发布。正式部署无需提前打包或单独审查 diff。遇到运行时不匹配、发布冲突或结果未知时，先核实对应状态。

### 可选 diff 审查

用户要求先看远端差异，或本次确实需要审计时，显式选用 `--review`。该模式构建当前代码、上传 `temp-diff` 并返回脱敏 diff、`reviewDigest`、`archivePath`、`sha256` 和选定版本，不 publish：

```bash
qdmp-cli backend deploy --review --description "<本次说明>" --json
```

只有选用该模式才有两阶段流程。结果为 `status="diff_review_required"` 时检查脱敏 diff；Go 私有 `main.go` 注入或 Node `.qdmp-runtime-config.json` 投影属于预期，秘密正文须脱敏。发现原始凭据文件、无关文件或异常删除时先处理。仅查看 diff 不构成生产发布授权。已有正式发布授权且检查通过时，使用返回的同一归档、摘要、版本和说明继续，不再询问版本：

```bash
qdmp-cli backend deploy --archive <同一ZIP> --sha256 <同一SHA256> --version <同一vX.Y.Z> --description "<同一说明>" --review-digest <本次reviewDigest> --json
```

审查继续时先校验归档字节与 manifest 的 configSha256，再重新核验远端 diff；匹配才上传同一归档字节并 publish。配置或源码改变后重新构建，选用审查时重新审查；远端 diff 改变则返回新的待审查结果，不 publish。`reviewDigest` 只绑定本次观察到的 diff 和本地制品，不提供跨机器并发隔离。不要在选用审查后跳过实际检查。

| 返回状态 | 处理 |
| --- | --- |
| `diff_review_required` | 仅可选审查模式；尚未正式发布，检查本次 diff 和授权后提交匹配的 reviewDigest。 |
| `pipeline_pending` | 已触发发布但轮询预算用尽；保留版本、归档摘要并查询已有 Pipeline，不重新 deploy/publish。 |
| `acceptance_required`、`deploymentAccepted=false` | Pipeline 已返回，继续用下节的 CLI 验收入口核对发布和运行证据。 |
| configSha256 不匹配 | 本地配置已漂移，在发布前拒绝；重新构建，选用审查时重新审查，不能修改 manifest 或重试旧包。 |
| 请求失败、返回结构无法识别或写入结果未知 | 保留脱敏错误；按 `uploading` 进度事件中的目标版本查询远端版本、Pipeline 和日志，不盲目重放有副作用的命令。 |

## 上线验收与失败处理

已有收集授权时，按下面的验收证据记录本任务的部署节点。发布或验收返回明确错误时记录 `failed`；部署已触发、验收尚未完成时记录 `blocked`；证据齐备后记录 `succeeded`。沿用任务开始时的 `invocation_id`，只提交脱敏结果摘要。

发布后在项目根目录运行 `qdmp-cli backend inspect --version <本次发布版本> --json`。CLI 从项目配置读取 AppID，校验生产开放平台登录态，访问固定的正式 GitLab 和 Aliyun MCP 端点并返回筛选后的 Pipeline 和运行版本证据。Agent 请求已实现的健康接口并核对各项验收结果。CLI 不支持 `inspect` 时，检查已安装版本并使用支持该命令的 CLI。生产验收的凭据由 CLI 处理，禁止通过临时脚本或宿主工具参数转发生产 AppSecret。发布完成必须同时具备以下证据：

- 本次 Pipeline 的 `build` 和 `deploy` Job 成功。
- 正式部署的两个新副本均 Ready。可用同一次成功的 deploy Job 中目标为 2 个副本的记录，以及最终 `kubectl rollout status` 成功记录作为证据。只有中间的 `1/2 updated` 或 `1/2 available` 时仍待验收。
- 核对 `inspect` 返回的运行版本与目标版本相同。
- 单次请求实际实现的健康和就绪接口均通过；默认 Go 模板为 `/healthz`、`/readyz`，Node 按其已核对路由验收。前者证明进程存活，后者检查已启用的 MongoDB；未配置数据库时的 200 不能证明数据库连通。业务使用数据库时另须验证真实读写。不要把 workflow 专用存储能力写成通用模板保证。

`inspection_failed` 时按 `failures` 报告阻塞原因，暂停全栈流程中的前端上传。`inspection_incomplete` 或 Job、Ready 数量、健康证据缺失时，报告“发布已触发 / 验收未完成”及缺少的证据。`inspection_complete` 后仍需完成实际就绪和健康检查。MCP 不返回所需 Ready 证据时，先查实际 deploy 日志，仍缺失则如实保留未验证。

失败时保留 `inspect` 的 Pipeline 和 rollout 证据。需要更多生产日志时，使用已获授权的只读平台入口，保留同一版本与 Pipeline。遵守云服务的停止与限速规范，禁止对 404、WAF 或权限错误持续探测。发布请求结果不明时先查版本和 Pipeline，不能盲目重放。

等待失败 Pipeline 结束，修正后用新 patch 发布并重做全部验收。保留健康旧副本，不强删旧 Pod、不强制流量进入故障副本。用户要求回滚时先展示当前与目标版本、按授权调用 `qdmp_gitlab_rollback`，同样核对 build/deploy、两个 Ready、版本及健康检查；回滚不修改历史版本内容。

只有验收全部通过，才继续全量部署的前端上传并核对其使用的服务地址为 `https://{appId}.qiandaomp.com`；默认模板从公开 AppID 推导地址，无需新增或替换常量，旧项目按实际地址配置处理。最终报告版本、Pipeline / Job、Ready 数量、运行版本和健康结果；归档摘要保留在脱敏机器记录中，无需用户核对。秘密 ZIP 用完后及时清理，保留脱敏记录供排查。
