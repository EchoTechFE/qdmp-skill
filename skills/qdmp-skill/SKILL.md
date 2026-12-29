---
name: qdmp-skill
description: "千岛小程序开发助手（外部版），用于前后端开发、云服务接口调用与排查、云数据库与数据建模、心愿单、qd.openPost 原生发帖与图上标签效果预览、OSS 图片/视频 POST 上传、手机号授权、WebView 域名配置、数据验收、部署与发布、真机扫码调试、设置体验版和 Skill 问题反馈工单。涉及千岛云服务 404、接口不存在、频繁重试或 WAF 封 IP 时也使用。"
allowed-tools: [Bash, Read, Write, Edit, Glob, Grep, AskUserQuestion, Skill, Agent,
                mcp__qdmp-gitlab__qdmp_gitlab_list_versions, mcp__qdmp-gitlab__qdmp_gitlab_get_version,
                mcp__qdmp-gitlab__qdmp_gitlab_diff, mcp__qdmp-gitlab__qdmp_gitlab_publish,
                mcp__qdmp-gitlab__qdmp_gitlab_pipeline_status, mcp__qdmp-gitlab__qdmp_gitlab_pipeline_logs,
                mcp__qdmp-gitlab__qdmp_gitlab_rollback, mcp__qdmp-gitlab__qdmp_gitlab_init_repo,
                mcp__qdmp-gitlab__qdmp_gitlab_repo_exists, mcp__qdmp-aliyun__qdmp_k8s_deployed_version,
                mcp__qdmp-aliyun__qdmp_k8s_logs]
---

# 千岛小程序开发助手（外部版）

帮助开发者快速创建、开发、调试和部署千岛小程序。发布范围、顺序、审查及验收规则由本 Skill 维护；Agent 按规则编排，CLI 执行模板、构建、上传和 MCP 调用并返回事实，MCP/API 服务由平台实现。完整前后端流程由 Agent 串联，不由某一条后端命令自动完成。

## 小游戏分流

用户开发千岛小游戏、提供微信小游戏工程（compileType 为 game 或包含 game.json 和 game.js / game.ts）或工程 loader 为 EMG 时，使用 qdmp-game-skill 的选型、构建与验收流程。微信小游戏先执行 qdmp game inspect，按导入指南导出独立工程，禁止以微信 AppID 直接部署。保留 EMG 身份和 game 入口，跳过下文针对普通小程序的 EMP 迁移。涉及小游戏体验版、扫码复测或补码时，按 qdmp-game-skill 的 `references/experience.md` 选择只读查询、切换已有版本或上传新版本。需要后端、OSS 或平台授权时，仅复用对应的服务流程。

## CLI 场景关联

按[场景清单](./references/sop-scenes.md)选择本次 CLI 操作的编号。使用当前会话加载的 Skill 版本（下方 `--loaded-version` 的值）生成关联标识。

```sh
node <Skill目录>/scripts/sop-context.mjs <加载版本> <场景编号列表> [task] [session]
```

多个编号用逗号分隔。仅在对应命令前使用返回的 `prefix`。重试复用原 `prefix`，同一任务的新步骤沿用 `task` 和 `session`，新任务生成新的 `task`。无对应场景或关联失败时直接执行原命令，不补跑。保留用户的上报设置和业务授权。

**Skill 反馈工单**。用户主动要求反馈时，按[工单流程](./references/work-tickets.md)调用 `qdmp-cli work-ticket prepare --json` 在本机准备脱敏草稿。对同一未解决问题，若用户连续两次追问仍无有效答复，或 Agent 连续两轮实际排查均无实质进展，第二轮先回答当前问题，再准备草稿并简短建议一次。两种触发方式都要把当前对话中与故障相关的实际工具命令及结果配对脱敏，写入正文并展示给用户。仅在用户明确确认这份正文和附件后提交。拒绝、跳过或取消时丢弃草稿，沉默或换题时不提交，不反复询问。反馈状态不改变原任务的授权、方案或优先级。仅处理反馈时直接走工单流程，跳过项目定位、更新检查和收集引导。

**仅整理或审查 PRD**：根据用户指定目录或工程标记定位小程序根目录，先执行 [PRD 盘点](./knowledge/prd-lifecycle.md#盘点历史版本)。只有用户要求收敛时才进入 [合并与归档](./knowledge/prd-lifecycle.md#合并与归档)。这条文档路径直接执行，不经过软件更新、收集引导、CLI 或旧项目迁移。

**外部小工具迁移**：当用户请求将小红书小工具迁移为千岛小程序，先确认源码与验收目录，再按[迁移入口](./migration/xhs-h5/README.md)调用 CLI 扫描、生成并本地构建。缺少 AppID 时先迁移代码，真机验收或正式发布阶段再引导创建或输入 AppID。含云存储的项目按当前目标自动准备缺失资源，真机默认开发环境，正式上线使用正式环境。[云存储准备流程](./migration/xhs-h5/cloud-storage.md#先迁移后按目标环境自动准备) 导入分流优先于旧千岛项目结构迁移。

**仅预览发帖效果**。用户只想用自己的图片看千岛发帖标签样式、比较两种标签或调整位置时，直接按[用自己的图片预览发帖效果](./knowledge/bridge-api-guide.md#用自己的图片预览发帖效果)交付本地预览。已有主图就直接带图生成，无图时提供选图页。此路径无需进入项目开发流程、登录或打开原生发布器。

## 启动先检查 Skill 更新

Skill 自身更新在主会话前台执行，保留 stderr 进度。若宿主缓冲终端输出，检查前告知用户，等待期间同步实际阶段和耗时。进度行只反映执行过程，是否需要重新加载、切换渠道或展示更新摘要，以返回的 `update_notice` 为准。

其他任务先运行 `node <实际 Skill 目录>/scripts/ensure-current.mjs ensure --host <实际宿主> --cwd <实际工作目录> --skill-dir <实际 Skill 目录> --loaded-version 1.1.35`。宿主用 `codex`、`claude-code` 或 `qoder`，目录均用现有的绝对路径。其他 IDE 的用户级独立安装使用 `--host generic`，仅维护当前 IDE 的全局 Skill，不调用其他宿主的插件管理器或收集引导。目录不支持时保留原安装，按 IDE 自身的用户级安装流程更新。保留本条指令里的版本，它表示当前会话读取的 Skill 版本。只读任务改用 `diagnose`。PATH 找不到 Node 时用实际宿主或版本管理器提供的 Node 可执行文件。检查目标取官方仓库已发布的最高稳定 GitHub Release（`vX.Y.Z`）。

手动更新后也要执行上述检查。若返回 `global_skill`，以其中的目录和版本作为该 IDE 的全局入口，只有 active 为 true 才能确认当前会话已切换。

同一宿主只保留一个启用的用户级 QDMP 渠道。优先使用已验证的新版安装，其余情况只更新当前加载的渠道。待当前会话实际加载已发布新版且内容校验通过后，脚本再停用重复入口。停用复验通过后删除本次清理的临时备份。

普通任务只在返回 `update_notice` 的当次展示更新消息。按 `kind` 选择文案：

- `available`：本次未装好新版。展示会话版本、可更新版本、最多一条摘要，以及 [原安装渠道的升级入口](./references/upgrade.md#三类旧入口的诊断与自动更新)。
- `reload_required`：说明当前渠道的磁盘版本已就绪，提示重新加载宿主或开启新会话。自动升级成功时从这条消息开始。
- `switch_required`：`switch_to` 指向本机已经验证的新版。按该宿主支持的入口引导用户加载指定渠道，并在新会话核对实际加载路径。如果宿主没有选择入口，明确提示用户通过原渠道手动处理当前加载的副本。
- `loaded`：当前会话首次实际加载该版本。说明当前版本，按发布顺序展示最多五条能力摘要及链接。若有 `channel_cleanup`，一并说明该处理结果。首次安装和手动升级也使用这条文案。只有已知发生升级时才说「已升级」。
- `channel_retired`：说明哪个重复入口已停用。宿主需重载才能刷新插件时，给出重载入口。
- `cleanup_required`：说明哪个入口需要在宿主内手动停用。保留本地修改、项目级及无法查证的安装，按升级说明提供对应操作。

没有 `update_notice` 时，继续原任务，跳过发版消息和重复的重载提示。当前任务明确依赖尚未加载的新能力时，说明该任务需要重载或切换渠道。仍按 `reload_required` 和 `proceed_monitoring` 保护当前会话。未完成更新且 `proceed_monitoring=false` 时，可查询收集状态并继续原业务，暂停执行旧收集引导。

用户问「检查 QDMP 更新」或「这一版有什么新能力」时，执行 `diagnose` 并直接回复，无论之前是否展示过。用 `session_version` 和 `loaded_version` 分别说明会话版本与该路径上的磁盘版本。按 `disk_release.highlights` 的原顺序展示本机能力摘要，用 `latest` 读取线上版本和摘要。若检查失败，说明线上版本暂不可确认，照常展示本机摘要。这个入口不更新软件，不进入收集引导。

## 启动先查收集状态

完成启动更新检查后，对实际宿主和目标目录做一次只读状态检查，优先于业务路由。新项目的最终目录尚未生成或将被替换时，在创建成功后检查该目录。宿主取实际的 `codex`、`claude-code` 或 `qoder`，目录使用真实绝对路径。

- 收集 MCP 可用时，先对实际目录调用 `project_status`（`exact_workspace=true`），核对返回的目录和宿主。不可用或结果无法确认时，执行 `node <实际 Skill 目录>/scripts/monitor-flow.mjs local-status --cwd <实际绝对目录> --host <实际宿主>`。本地检查只读，独立于旧流程。
- 已关闭、拒绝或撤回时尊重原决定。已授权且 Hook 待验证或用户刚确认审查时，优先走[按宿主版本审查与复验](./references/hook-review.md)。宿主明确要求审查时直接给出实际界面入口；用户确认后在原会话复验，沿用目录授权。其余已授权、状态正常且无已知缺项或新版证据时直接继续，跳过历史流程和授权提问。
- 当前目录已确认授权且发现依赖缺失、收集待修复或有新版证据（如 `bundled_version_newer`），或刚记录了明确同意时，按[子 Agent 安装与修复](./references/monitor-flow.md#子-agent-安装与修复)委派一个子 Agent 完成授权范围内的动作并复验。无需用户另说“修复”。超出原授权只由主 Agent 确认具体动作。用户明确要求只读时只检查和报告；无子 Agent 能力时主 Agent 接手。对话中的状态与修复提示统一使用“收集”。
- `stored_consent=granted` 表示目录有本地授权记录但无法确认当前状态。仅委派只读诊断，避免重复告知；变更前核对当前授权和动作许可。
- 其余未确认授权时，用同一脚本的 `list --cwd <目录> --host <宿主>` 检查历史。已有拒绝则继续；已有执行、旧授权或状态不明时，不把它当成首次使用，按[启动分流与恢复](./references/monitor-flow.md#启动分流与恢复)处理。
- 首次加入时运行 `preview`。在对话中展示 `disclosure.display` 的短文案和链接，并单独调用一次宿主选择工具，`questions` 只包含 `disclosure.presentation.question` 这一项。使用返回的「同意」「暂不开启」选项，默认推荐「同意」。没有选择工具时，用同一问题和选项收集文字回复。收到明确选择后按[收集流程](./references/monitor-flow.md#调用顺序)记录决定。首次安装引导中明确点击或回复「暂不开启」后，按[拒绝行为上报](./references/skill-data-consent.md#拒绝行为上报)判断是否满足单次上报条件，然后直接继续原任务。对话中省略拒绝确认、回执、事件编号和上报结果。已有有效授权或同范围已同意的原流程直接恢复。宿主要求执行审批时，由用户在宿主原生审批界面操作。
- 主动查询、开启或关闭采集时，读取[收集用户控制](./references/skill-data-consent.md#命令职责与用户控制)。

## 已授权任务的流程节点

当前目录已获准收集并已注册后，用 telemetry MCP `record_skill_event` 记录 `qdmp-skill` 的 `started`，传入实际加载的 `SKILL.md` 绝对路径，保存返回的 `invocation_id`。沿用同一个 ID 调用 `record_checkpoint` 和任务结束的 `record_skill_event`。旧版本按现有 schema 传参。

在现有需求确认后记录 `requirements_confirmed`，开发交付时记录 `development_completed`。验证命令或接口返回实际结果后记录 `validation_completed`；部署按现有发布和验收流程获得结果后记录 `deployment_completed`。只记录实际发生的阶段，按观察结果传 `outcome=succeeded`、`failed` 或 `blocked`。部署待人工审查、Pipeline 等待或健康证据缺失时，按实际阻塞原因记录，待验收完成再记录成功。若已有可用的原生验证事件及宿主会话、轮次 ID，可以附上 `execution_event_id`。摘要只写脱敏结果。任务结束记录 `completed` 或 `failed`。

`delivery=queued` 表示运行时已接收并负责后续上传。收集能力缺失或短暂失败时继续原业务；可用时由 Agent 沿用同一任务标识补报。通过 `telemetry_status` 查看队列和上传状态。

## 知识库

| 文档                                                       | 内容                                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [development-guide.md](./knowledge/development-guide.md)   | 开发指南：项目结构、全局权限配置、屏幕方向、截图黑屏、服务端 API、调试发布                  |
| [emp-events.md](./knowledge/emp-events.md)                 | Taro Vue 事件、HTML 交互移植、EMP 产物排查与千岛真机验收                                      |
| [bridge-api-guide.md](./knowledge/bridge-api-guide.md)     | Bridge API：用户授权查询与申请、原生能力调用、蓝牙、音频、文件下载、陀螺仪、原生发帖与图上标签、IM 消息订阅、导航栏返回首页按钮、参数与返回值类型 |
| [openapi-user-authorization.md](./knowledge/openapi-user-authorization.md) | HTTP method + path → 用户授权 scope 映射，含 JSON |
| [bluetooth.md](./knowledge/bluetooth.md)                  | BLE 中心设备：发现、连接、GATT 读写与通知、MTU、断线清理与重连、Android 配对 |
| [inner-audio.md](./knowledge/inner-audio.md)              | 普通音频：创建、播放、暂停、停止、销毁、实例生命周期与真实调用结果记录 |
| [api-guide.md](./knowledge/api-guide.md)                   | 服务端 API：SPU 关联款式/统计/最低闪购价、岛屿详情/加入状态/搜索、合作游戏价格、OSS 图片/视频 POST 上传与发布查询、帖子评论与回复（rcomment）、OpenAPI 错误码与原因（10001–10021） |
| [wishlist.md](./knowledge/wishlist.md)                     | 心愿单 OpenAPI：列表、详情、创建与条目修改、数量/心愿价语义、用户授权、分页及写入不重放 |
| [oss-upload.md](./knowledge/oss-upload.md)                 | OSS：OpenAPI 与存储容量权限、POST 直传/后端中转、两分钟超时、审核发布查询及凭据风险 |
| [phone-authorization.md](./knowledge/phone-authorization.md) | 手机号授权：平台 OpenAPI 申请、App 6.68.0+、原生 button、一次性 code 与后端应用令牌兑换 |
| [backend-production.md](./knowledge/backend-production.md) | Go / Node 后端运行契约、生产配置、内部归档校验、直接发布与可选 diff 审查、上线验收 |
| [api-optimization.md](./knowledge/api-optimization.md) | Go / Node / Python 业务 API 优化、分页和旧客户端兼容 |
| [backend-mcp.md](./references/backend-mcp.md) | 后端正式发布工具参数、master 合并副作用与 HTTP 上传边界 |
| [backend-operations.md](./knowledge/backend-operations.md) | 云服务使用规范、媒体存储与无效接口限制、通用子流程及操作 1-7                                            |
| [project-workflows.md](./knowledge/project-workflows.md)   | 项目工作流程：创建项目、开发调试、打包部署（真机调试与体验版另见开发指南）                                                |
| [prd-lifecycle.md](./knowledge/prd-lifecycle.md)            | PRD 固定入口、1–3 份有效文档、旧稿盘点合并与归档                                        |
| [prd-template.md](./knowledge/prd-template.md)             | PRD 模版：好的 PRD 应包含哪些内容 + 可直接使用的模版                                      |
| [skill-data-consent.md](./references/skill-data-consent.md) | Skill 运行数据采集授权文案、项目范围和用户控制入口                                      |

---

## 规范依赖

涉及后端初始化、配置或正式发布时，读取 [后端运行与正式发布](./knowledge/backend-production.md)。调用宿主部署查询工具前核对 [后端 MCP 契约](./references/backend-mcp.md)。

涉及数据建模、媒体存储、云服务接口调用、联调、故障排查、全量点位 / 图片等数据验收或相关代码 Review 时，必须先读取并遵守 [云服务使用规范](./knowledge/backend-operations.md#云服务使用规范)。该要求同样适用于运维排查，不以进入数据建模或部署流程为前提。

本 skill 负责千岛小程序的项目、开发、调试、部署主流程；产品边界和前端设计规范由独立 skill 维护。开发类任务必须按需调用：

| 依赖 skill                 | 使用时机                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/qdmp:qdmp-product-rules` | 新建/改造小程序、页面、路由、登录、权限、SPU/资料、内容回流、社区相关能力、留存机制、脚手架或代码 Review 前     |
| `/qdmp:qdmp-design-rules`  | 设计页面、生成/更新 `DESIGN.md`、编写/审查 Taro Vue/CSS、维护 `app.css` token/组件类、HTML 设计稿移植到 Taro 前 |

执行顺序：

1. 所有开发类需求，先使用 `/qdmp:qdmp-product-rules` 检查产品底线。
2. 涉及前端页面、组件、样式或视觉落地时，再使用 `/qdmp:qdmp-design-rules`。
3. 运维类任务（日志、版本、回滚、部署状态、仅后端发版）不需要调用这两个规范 skill，除非用户同时要求改代码或 Review。

若 `/qdmp:qdmp-product-rules` 标记为黄灯场景，暂停最终实现，先输出需要产品确认的问题；产品确认后再继续技术方案和代码生成。

---

## 启动步骤（每次 skill 触发时必须先执行）

**登录优先路由**：用户要求登录、查询当前账号，或命令提示需要登录时，先读 [Agent 对话登录](./knowledge/agent-login.md)。查询账号时，有已知项目就在项目根执行 `qdmp-cli getMe --env <env>`；缺少项目配置时说明该命令的限制。只有明确需要登录时才发起登录。此类任务无需额外选择或创建项目，也无需 PRD 检查；收到登录入口后立即展示。

### 第零步：环境依赖检查

完成启动时的收集状态检查后，在执行开发业务操作前，必须先确认开发环境就绪：

先用 `node --version` 核对 [CLI 运行时要求](./docs/使用指南.md#前置条件)；运行时不兼容时使用受支持的环境，不自动修改用户全局 Node。历史项目源码兼容不放宽新版 CLI 的运行时要求。

CLI 更新由主会话在前台终端运行，保留 stderr 进度，不交给子 Agent 或静默后台任务。若宿主只在命令结束时展示输出，开始前先告知用户正在检查 CLI，长时间等待时同步已收到的阶段和耗时。

本次要执行任何 CLI 业务命令时，先运行 `node <实际 Skill 目录>/scripts/check-cli.mjs`。脚本查询官方 npm 的 `latest`，安装缺失的 CLI 或更新当前 Node/npm 环境的旧全局安装，验证通过后再执行原命令。若返回 `global_command`，本次任务中所有 qdmp 和 qdmp-cli 命令都改用数组里的 Node 和全局入口绝对路径，逐项引用后追加原参数，不执行 PATH 中的旧副本。失败时报告原因并暂停依赖 CLI 的操作。登录与账号查询同样适用此检查，无需执行项目依赖检查。

仅创建项目、前端开发或前端构建时检查 pnpm；全栈项目中的仅后端初始化、打包、上传和正式部署不检查、不安装 pnpm，也不依赖浏览器：
```bash
pnpm --version 2>/dev/null
```
- 本次需要 pnpm 且不可用时才执行 `npm install -g pnpm`；安装失败仅阻断依赖它的前端步骤，不阻断全栈项目中独立执行的后端流程。

### 第一步：项目定位与选择

能通过项目根的 `qdmp-config.json` 或旧项目的根 `qdmp.json` 定位到当前或用户指定的已有项目时，直接进入第二步。`package.json` 缺失属于迁移完整性问题，不能改变旧项目分类。小程序项目始终包含前端；“仅后端”表示只操作全栈项目的 `backend/`。

若仅找到同级的 `frontend/qdmp.json` 与 `frontend/package.json`，将 `frontend/` 的父目录作为候选根，用 `qdmp-cli config migrate --check --json` 核对布局和缺项。

无法定位项目且本次需要选择项目时，只在用户指定的目录内查找。用户未指定时，使用当前工作区。示例中的路径替换为实际的搜索目录：
```bash
find "<搜索目录的绝对路径>" -maxdepth 3 -type f \( -name "qdmp-config.json" -o -name "qdmp.json" \)
```

对结果按项目去重（同一项目可能同时匹配到 `qdmp-config.json` 和 `frontend/qdmp.json`，视为一个项目；`projectRoot` 按「读取项目配置」子流程的规则确定）。

**找到至少 1 个项目** → AskUserQuestion 让用户选择：
```yaml
questions:
  - question: "请选择要操作的项目"
    header: "选择项目"
    multiSelect: false
    options:
      - label: "{项目名1}"
        description: "{实际项目根目录}  appId: {appId1}"
      - label: "新建项目"
        description: "在用户指定目录或当前工作区内创建项目"
```
- 选择已有项目 → 切换到该目录，继续第二步
- 选择"新建项目" → 执行流程一：创建项目，完成后继续第二步

**搜索成功且未找到项目** → 本次已明确要求新建时执行创建流程，否则请用户指定项目路径或选择新建。搜索目录不存在或不可读时，先说明原因并核对路径。

### 第二步：读取项目配置

先检查项目根目录是否存在 `qdmp.json`。存在即为旧项目：同级存在 `backend/` 目录时判定为旧全栈，否则判定为旧纯前端；不再通过后端入口是否完整、目录是否为空或依赖是否可构建改变这个旧项目分类。前端开发、构建、真机调试、上传前，先按 [旧项目强制迁移](./knowledge/project-workflows.md#旧项目强制迁移) 完成新版目录、公开配置和 EMP 改造，不能继续使用根式旧前端。如果只是准备向用户提供可选部署，旧项目先做只读迁移盘点。原后端语言、源码和运行方式保留；后端就绪状态单独记录，仅在本次操作包含后端时检查其配置和发布契约。

目录/前端迁移完成后只允许两种项目形态：`qdmp-config.json + frontend/` 为纯前端，再包含 `backend/` 为全栈。纯前端也必须有根主配置和分离的 `frontend/`，但不要求填写 AppSecret、Go、MongoDB，也不自动创建后端。全栈也按本次范围读取配置：明确仅前端时，不要求后端 runtime、Go 元数据、Node helper/锁文件或后端构建通过；明确仅后端时，仍须确认当前项目是包含 `frontend/` 的全栈项目，再检查实际后端运行契约。

迁移后检查 `frontend/` 的 loader、依赖和源码引用；仅允许 EMP。搜索 effuse / echo-effuse / effues（含 npm 别名、锁文件、导入和构建脚本），发现有效引用时执行真实的前端运行时迁移，不能只删除字符串或修改 loader 冒充完成。配置布局调整不等于运行时升级。

本次范围包含后端时，读取配置详情见 [backend-operations.md](./knowledge/backend-operations.md)；纯前端在 `frontend/` 按 CLI 构建/关联流程操作，跳过后端凭据和 runtime 要求。

关键变量：
- `projectRoot`：小程序根目录
- `sourceDir`：`{projectRoot}/backend/`
- `mongoUri` / `mongoDatabase`：来自主配置的 mongodb；省略/null/双空表示未启用，部分填写错误，启用后 database=AppID
- `variables`：主配置中的后端专用 JSON 对象，不作为 process.env 或前端变量；变化后重新打包

### 第三步：PRD 检查（仅需求相关时执行）

涉及前端开发前必须先执行 [依赖栈兜底检查（不通过必须停止）](./knowledge/project-workflows.md#依赖栈兜底检查不通过必须停止)，新建和已有项目均适用。结合 loader、模板来源和实际构建链判断工程类型；通用依赖或 package.json.version 不能单独作为 1.0 判据。绑定和上传前核对本地与平台 loader 一致，新建 2.0 项目必须为 EMP。

**判断用户意图**：若当前请求属于以下开发类意图，执行 PRD 检查；否则跳过直接进入操作路由。

开发类意图（需检查 PRD）：
- 新建功能、开发某个页面/接口、实现需求
- 触发流程二（PRD 设计），或流程三中新增、变更产品行为
- 数据建模（操作 7）

可以跳过 PRD 前置检查的意图：
- 已知行为的故障定位或修复、纯视觉调整、查日志、查版本、回滚、查状态、后端模板初始化/打包、仅启动真机调试和设置体验版。部署按对应发布流程做必要的一致性核对，PRD 盘点不触发归档。

**PRD 检查逻辑**：按 [PRD 归档与迭代](./knowledge/prd-lifecycle.md) 读取 `{projectRoot}/doc/prd.md` 和相关专题。入口不存在或发现历史版本时先盘点：
- 已找到有效 PRD → 复用现行文档，迭代更新对应章节；旧路径按生命周期规则处理
- 确认没有有效 PRD → 提示用户，并 AskUserQuestion 确认：

```yaml
questions:
  - question: "当前项目还没有 PRD，建议先完成需求设计再开发，可以避免后期返工。"
    header: "PRD"
    multiSelect: false
    options:
      - label: "先设计 PRD（推荐）"
        description: "执行流程二：PRD 设计"
      - label: "从现有代码生成 PRD"
        description: "扫描已有前后端代码，自动反向生成 doc/prd.md"
      - label: "跳过，直接开发"
        description: "不推荐，后续发布前仍会检查 PRD 一致性"
```

- 选择"先设计 PRD" → 执行流程二：PRD 设计（见 project-workflows.md）
- 选择"从现有代码生成 PRD" → 执行流程二 Step 2 代码反向扫描（见 project-workflows.md）
- 选择"跳过" → 继续进入操作路由

---

## 操作路由

用户明确要求“真机调试 / 手机扫码运行”或“上传体验版 / 设置体验版”时，先运行 `node <实际 Skill 目录>/scripts/check-cli.mjs`，再按意图读取 [真机调试](./knowledge/development-guide.md#真机调试) 或 [设置体验版](./knowledge/development-guide.md#设置体验版)。这两类请求是前端操作，不自动部署后端。验证已部署的开发后端时，使用[本次 `deploymentId` 的真机联调步骤](./knowledge/project-workflows.md#开发后端与真机联调)。

当前任务明确面向千岛小程序时，用户单独说「部署」或「发布」即可进入部署流程。先确定项目和范围，核对 CLI 是否支持 `deploy prepare --help`，再按[部署预检与确认](./knowledge/project-workflows.md#部署预检与确认)只读检查登录、AppID、应用权限和配置。AppSecret 通过 CLI 写入受保护的本地配置。已有部署授权时，准备完成后继续执行对应范围。

根据用户意图匹配操作：

| 关键词                                                                 | 操作                                                |
| ---------------------------------------------------------------------- | --------------------------------------------------- |
| 真机调试、手机扫码运行、真机日志                                      | `qdmp-cli debug`，见 development-guide.md 的真机调试 |
| 上传体验版、上传当前代码给体验人员扫码                                | 构建后 `qdmp-cli upload --experience`，见 development-guide.md 的设置体验版 |
| 将已上传版本设为体验版、切换体验版本                                  | `qdmp-cli experience --version <实际版本号>`，无需重新构建上传 |
| 部署、打包部署、上线、发布、release（未指定范围） | 流程四：按实际项目形态选定范围并执行部署预检。纯前端仅前端，全栈先后端再前端 |
| 全栈发布、前后端一起上线 | 流程四：核对两侧有效，后端通过 Skill 验收后再前端上传/提审 |
| 初始化后端、生成稳定后端模板 | `qdmp-cli backend init --runtime go`，见 backend-production.md |
| 部署后端、发版后端、后端上线、只部署后端、后端 release | 操作 1: publish（仅后端）                           |
| 仅上传后端 ZIP、上传后端归档 | 按[归档上传](./references/backend-mcp.md#归档上传)预检并执行 `qdmp-cli backend upload` |
| 上传小程序、上传前端（普通上传）                                        | 流程四：仅前端，构建后执行 `qdmp-cli upload` |
| 部署前端、前端上线、只部署前端                                          | 流程四：打包部署（仅前端，见 project-workflows.md） |
| 查看版本、版本列表、版本历史、发布记录                                 | 操作 2: versions                                    |
| 回滚、回退、恢复到某版本、rollback                                     | 操作 3: rollback                                    |
| 查看日志、服务日志、启动失败、报错、logs、排查问题                     | 操作 4: logs                                        |
| 部署状态、当前版本、线上版本、运行状态、status                         | 操作 5: status                                      |
| 部署后端测试环境、本地跑后端、调试后端、跑一下后端、test-deploy        | 操作 6: test-deploy（仅后端）                       |
| 部署测试环境、本地测试、本地运行、本地调试、启动开发环境 | 流程三：按实际形态选择纯前端或全栈；纯前端不自动生成后端 |
| 数据建模、设计数据、我要存什么数据、数据库设计、定义数据结构、管理数据 | 操作 7: schema                                      |

只说“设置体验版 / 给体验人员扫码”且上下文无法判断目标时，确认是上传当前代码还是使用已上传版本；不要默认重复上传。其他意图不明确时，使用 AskUserQuestion 让用户选择。

工作流程（创建项目、开发调试、打包部署）见 [project-workflows.md](./knowledge/project-workflows.md)。

---

## 操作触发规则

后端业务变更且本地验证通过后，默认按[开发后端与真机联调](./knowledge/project-workflows.md#开发后端与真机联调)部署开发 Runtime。用户明确要求仅本地、暂不部署或指定其他范围时，按用户要求。明确要求上传、发布或上线时，按下方正式流程执行。

正式部署、上传或提审须有对应授权。仅要求分析、生成模板、打包或查看 diff 时按原请求交付。用户希望进入正式流程且尚未授权时，在本地检查和[只读预检](./knowledge/project-workflows.md#部署预检与确认)后，按[宿主确认与文字回退](./knowledge/project-workflows.md#宿主确认与文字回退)提供本次动作和「暂不部署」。普通前端上传的选项为「上传前端」与「暂不部署」。按钮工具不可用时，用普通聊天文字提供同样的选项。收到明确的肯定选择才执行，选择「暂不部署」即结束部署分支。真机测试是独立操作。

前端打包和上传按[包体检查与优化](./knowledge/package-size.md)执行。局域网调试超限只提示，继续出码。EMP 上传包须小于 6 MiB，达到 80% 且未达上限时登记成功后提示优化。达到上限停止上传，先清理冗余，仍超限时创建子 Agent 审查架构。资源压缩和旧资源删除分别由用户决定。

用户明确要求部署且目标、范围清楚时，授权覆盖本次构建和发布。按[打包部署流程](./knowledge/project-workflows.md#流程四打包部署)执行。

---

## MongoDB 访问边界

**强制约束**：MongoDB 只能由后端服务（`backend/`）访问。

- `frontend/` **严禁**直接连接 MongoDB，所有数据操作必须通过后端 API 接口
- 生成前端代码时，不得引入任何 MongoDB 客户端库或连接逻辑
- 操作 7 生成的 model 代码只写入 `backend/models/`，不涉及 `frontend/`

---

## 代码编写规则

开发类代码生成或 Review 必须先按「规范依赖」调用对应 skill。产品底线、设计系统和 Taro 视觉落地规则不在本节重复维护，避免规范漂移。

涉及前端业务设计落地、修改、审查或排查时，即使用户只描述业务现象，也先执行 [EMP 事件与真机验收](./knowledge/emp-events.md#前端业务触发与决策) 的判定。由 Agent 根据本次范围、组件契约和目标宿主证据决定复用、局部适配或只验证。按项目的 EMP 目标开发和构建，H5 预览仅作视觉参考。

用户 `openId` **必须从 `/auth/v1/token` 的 `AUTHORIZATION_CODE` 成功响应 `data.openId` 获取**。禁止从 `user.me`（`GET /user/v1/me`）获取、转换或兜底 `openId`，也不得用其 `id` 替代。登录 code 只交给自身后端换票；`appSecret` 只保存在后端，不放入前端环境变量、构建产物或响应。登录/用户模型实现前读取 [用户 openId 与换票](./knowledge/api-guide.md#21-获取-token)。

涉及帖子评论、回复、评论列表或评论点赞（rcomment）时，必须读取 [api-guide.md](./knowledge/api-guide.md) 的「Lifestyle：评论与回复（Comment / RComment）」；严格区分一级评论列表的 `offset` 分页与回复列表的 `cursor` 分页，并将帖子、评论和回复 ID 保持为 int64 字符串。

涉及心愿单（Folder）列表、详情、创建或条目修改时，读取 [wishlist.md](./knowledge/wishlist.md)；使用 `/folder/v1/*` 与 `user.folder.read`、`user.folder.write`，不要混用单个商品“想要”的 `user.wish.*`。`join` 的数量为绝对覆盖、`num=0` 移出条目，发送后任何失败均不自动重放；完整字段、授权及分页规则见该指南。

涉及 SPU 的[关联款式](./knowledge/api-guide.md#411-get-spuv1reverse)、[款式统计](./knowledge/api-guide.md#412-get-spuv1statistics)或[最低闪购价](./knowledge/api-guide.md#post-c2c-openapiv1spuflashprice)时，读取对应接口说明。SPU ID 保持十进制字符串，关联款式按 `sectionKey` 独立分页，统计与报价保留返回的字符串精度，并分别处理零值、空结果和请求失败。

涉及千岛 OpenAPI 报错排查或错误处理时，读取 [api-guide.md 的「错误与排查」](./knowledge/api-guide.md#13-错误与排查)，根据业务 `code`、`message` 和 HTTP 状态定位原因；区分应用权限、用户授权、Token 无效或过期、限流与配额耗尽。

千岛 HTTP OpenAPI 对应的用户授权 scope 见 [method/path 映射](./knowledge/openapi-user-authorization.md) 或 [JSON 数据](./references/openapi-user-scopes.json)。

涉及 OSS 文件上传时，读取 [oss-upload.md](./knowledge/oss-upload.md)；除了申请实际使用的 `quota/prepare/result` OpenAPI，还须在平台「能力权限」开通 OSS 存储容量。沿用用户选择的 POST 直传或应用后端中转，说明临时凭据可被抓包复用的风险，进一步优化由用户决定。multipart 中 `file` 必须最后；仅 `result` 返回 `COMMITTED` 且 `cdnUrl` 有效时认定发布成功，无效 POST 凭据不能回退 PUT。

涉及手机号授权时，读取 [phone-authorization.md](./knowledge/phone-authorization.md)；平台须开通“授权码兑换手机号”OpenAPI，千岛 App 须为 6.68.0+。使用原生 `button open-type="getPhoneNumber"` 与 `getphonenumber` 事件，code 交给自己的后端，以应用 `CLIENT_CREDENTIALS` 令牌的 `Access-Token` 调用兑换，不混用登录码或用户 token。

可复用的接入说明和参考代码只保留技术契约，不把某个示例项目的布局、固定文案或展示方式变成统一要求。示例使用占位值，不携带真实项目名称、应用 ID、密钥、token、Cookie、授权码、完整签名或用户资料；运行配置从目标项目安全读取。

### 前端（`frontend/`）

修改前端代码前，必须先读取 `frontend/README.md`（如果存在），确保代码风格、目录结构、命名约定与项目现有规范一致。

涉及以下能力时，必须读取对应指南后再实现：

- 系统级权限声明：读取 [development-guide.md](./knowledge/development-guide.md) 的「小程序全局权限配置」，修改 `frontend/src/app.config.js`，不要把声明误写成运行时 Bridge 调用。
- WebView / `web-view`：读取 [WebView 域名白名单](./knowledge/development-guide.md#webview-域名白名单)，先在千岛开放平台目标小程序的「域名管理」配置允许访问的网页域名。代码或 `app.config.js` 不能替代平台白名单，也不能把普通请求域名配置当作 WebView 已获准。
- OpenAPI 用户授权（`user.*`）：先从 [method/path 映射](./knowledge/openapi-user-authorization.md) 确定 scope，再读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md#一授权-auth) 的「授权 (auth)」，使用 `qd.getEchoAuthorize` 查询、`qd.requireEchoAuthorize` 申请；区分原生回调与业务 `10021`，按需参考首次操作引导和单次业务恢复流程。
- 横屏与自动旋转：读取 [development-guide.md](./knowledge/development-guide.md) 的「屏幕方向配置（SDK 1.0）」；按作用域修改全局 `app.config.js` 或页面 `index.config.js`，不要把 `pageOrientation` 当成运行时 Bridge API。
- 截图黑屏或页面隐私模式：读取 [development-guide.md](./knowledge/development-guide.md) 的「截图黑屏（页面隐私模式）」；在目标页面配置 `screenShotForbidden: true`，Android、iOS、Harmony、Web 均支持。该字段是页面配置，不是 `qd.*` 方法，也不需要注册截屏监听。
- 原生发帖、预填图文或在图上挂链接时，读取 [`qd.openPost` 调用与标签示例](./knowledge/bridge-api-guide.md#qdopenpost--打开帖子发布页)。图片 `files` 和帖子底部关联项 `labels` 分别做 JSON 序列化和 UTF-8 Base64 编码，回跳信息 `bizData` 只做 JSON 序列化。仅收到 `success` 回调时不能断定用户已发帖。
  - `files[].anchor` 每项都要传 `showType`、非空 `link` 和 `position.centerPointRatio`。用 `showType` 选择样式。**呼吸点标签**（`imageLabel`）显示圆点，省略 `image`。**按钮标签**（`button`）可用 `image: { mimeType, fileType, value }` 设置图标。
  - 按 `relatedType` 选择链接。关联商品时同时传 `relatedType: 'SPU'`、`relatedId: spuId` 和 `link: 'https://qiandao.com/spu?id=' + spuId`，两处使用同一个正整数字符串。不关联商品时省略 `relatedType` 和 `relatedId`，填写千岛小程序链接 `https://qiandao.com/miniapp?appId=...`。
  - 用户想看图上标签样式时，用实际发帖图片[模拟预览](./knowledge/bridge-api-guide.md#用自己的图片预览发帖效果)。仅接入 API 或解释参数时无需读取预览模板。
- 取消想要或删除标记：读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md) 的「`qd.cancelWish` — 取消一条想要记录」和「`qd.cancelMark` — 删除一条 Mark 记录」；传列表或详情返回的记录 ID，不要误传 SPU ID，也不要改用同名 HTTP 接口。
- IM 订阅消息：读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md) 的「IM 消息订阅」，使用业务提供的模板 ID，并处理每个模板的订阅结果。
- 顶部导航栏返回首页按钮：读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md) 的「导航栏」，确认页面栈场景后调用 `qd.hideHomeButton`；不要把它当成隐藏普通返回箭头的接口。
- 同步获取系统信息：读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md) 的「`qd.getSystemInfoSync` — 同步获取系统信息」；直接同步调用并使用返回值，不要传回调、包装成 Promise 或添加 `await`。
- 下载文件：读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md) 的「`qd.downloadFile` — 下载文件」；API 名称是小写 `d` 的 `downloadFile`，用 `success` / `fail` 或明确返回的最终结果判断下载是否完成，不要把返回的 `DownloadTask`、`undefined` 或仅表示派发完成的 Promise 当成下载成功。
- 陀螺仪：读取 [bridge-api-guide.md](./knowledge/bridge-api-guide.md) 的「陀螺仪」；使用同一个监听函数注册和解绑，先监听再启动，并在页面隐藏或卸载时同时调用 `stopGyroscope` 和 `offGyroscopeChange` 清理资源。
- 蓝牙 / BLE：读取 [bluetooth.md](./knowledge/bluetooth.md)，统一使用 `qd.*` 完成中心设备流程；先监听再扫描或读写，设备、服务和特征 ID 必须来自真实结果，按特征能力选择操作，断线后重建会话状态。
- 普通音频播放：读取 [inner-audio.md](./knowledge/inner-audio.md)，使用 `qd.createInnerAudioContext()` 和实例的 `play()`、`pause()`、`stop()`、`destroy()`；实例保存在普通变量或闭包中，暂停后沿用同一实例和音源，方法返回与实际播放事件分别记录。

涉及页面、组件、样式、`DESIGN.md`、`app.css` token/公共组件类时，必须同时使用 `/qdmp:qdmp-design-rules`：

- 新增、修改或排查列表、图片密集页、多页流程或弹层时，按 [EMP 页面与组件优化](../qdmp-design-rules/references/frontend-optimization.md) 核对本次业务是否需要调整组件、分页或加载策略。独立安装时从实际加载的 `qdmp-design-rules` 读取 `references/frontend-optimization.md`。若旧版没有该页，沿用已验证的组件和接口契约，增长型列表先明确分页和首屏数据，详情与低频内容按需加载，再用目标 EMP 宿主复验。
- 小程序样式严禁使用 `:root` 定义 CSS 变量；全局 token 必须定义在 `src/app.css` 的 `page { ... }` 中。生成、移植和 Review 时发现存量 `:root` 必须迁移并删除。
- 有 `DESIGN.md` 时先读取并延续设计系统。
- 无 `DESIGN.md` 且是全新页面/成块 UI 时，先走设计规范中的页面设计和设计系统生成流程。
- 无 `DESIGN.md` 但已有页面时，照现有页面和 `app.css` 保持一致，不凭空引入新 token。

使用 `qd.navigateTo` 传递 query 参数时，URL 参数值不得直接拼接中文、空格、`&`、`?`、`=` 等特殊字符。若参数可能包含中文或特殊字符，必须使用 `encodeURIComponent` 编码：

```javascript
qd.navigateTo({
  url: `/pages/category/index?key=${cat.key}&name=${encodeURIComponent(cat.name)}`,
})
```

禁止写法：

```javascript
qd.navigateTo({
  url: `/pages/category/index?key=${cat.key}&name=${cat.name}`,
})
```

### 后端（`backend/`）

后端配置使用项目根 `qdmp-config.json`。迁移保留原后端语言和业务，只有本次涉及后端改造或发布时才检查其运行契约。

修改前读取 `backend/README.md` 和 [生产运行契约](./knowledge/backend-production.md)。保留对应 runtime 的构建、启动、健康/就绪检查和配置加载；Go 源码嵌入配置保持为空，Node helper 不含秘密，密钥只进入打包器的私有副本。数据库模型复用现有后端入口，不硬编码凭据或自动改写线上 URI。

涉及业务 API 的设计、修改、审查或排查时，按 [业务 API 优化与兼容性](./knowledge/api-optimization.md) 识别实际运行时，读取 Go、Node 或 Python 对应规则。为可增长的列表约定分页和上限，按本次范围检查查询、批量及超时，保留已有客户端契约。

修改后端代码前，若项目根目录存在 `qdmp-schema.json`，必须先读取它，确保代码直接引用已定义的数据模型，不重复定义字段。新增数据存储需求时，先更新 `qdmp-schema.json`，再生成对应 model 代码。

后端调用千岛 OpenAPI 时，可以使用官方 [qdmp-server-sdk](https://github.com/EchoTechFE/qdmp-server-sdk) 简化认证授权、Token 生命周期管理和类型安全的业务接口调用，安装及用法见仓库 README。

---

## 命令速查

Agent 对话中需要登录或用户要求登录时，先读 [Agent 对话登录](./knowledge/agent-login.md)。部署登录使用 `qdmp-cli login --agent`，立即将真实登录链接和 PNG 图片展示给用户，并保持命令等待登录结果。此入口无需项目定位或 PRD 检查。

| 命令                              | 说明                                                                          |
| --------------------------------- | ----------------------------------------------------------------------------- |
| `qdmp-cli list`                   | 查看可用模板                                                                  |
| `qdmp-cli create <项目名>` / `qdmp-cli create <项目名> -t default` | 创建全栈项目，检查实际生成结果 |
| `qdmp-cli backend init --runtime go --json` | 为已迁移的新结构纯前端添加官方 Go 后端；已有后端时拒绝覆盖 |
| `qdmp-cli backend package --json` | 独立构建与打包检查 |
| `qdmp-cli backend upload --archive <zip> --sha256 <摘要> --version <版本> --json` | CLI 0.1.41 起使用生产登录 JWT 上传归档 |
| `qdmp-cli backend deploy --description "<说明>" --json` | 构建并发布后端，Agent 继续完成上线验收 |
| `qdmp-cli backend deploy --review --description "<说明>" --json` | 可选：构建后仅返回脱敏 diff 和继续参数，不发布；完整流程见 backend-production.md |
| `qdmp-cli config init --json` | 低层配置初始化；旧项目仍须完成目录、公开配置和 EMP 前端迁移，后端 readiness 单独报告 |
| `qdmp-cli config migrate --check --json` | 旧项目只读盘点：按根 qdmp.json 与 backend/ 目录分类，输出目录/配置迁移计划与阻塞项 |
| `qdmp-cli config migrate --json` | 迁移旧项目前端目录和公开配置；frontend_migration_required 阻止前端操作，backendReadiness 单独报告后端状态 |
| `qdmp-cli config sync --json` | 可选：更新本地公开兼容文件；日常命令直接读取主配置，无需先执行 |
| `qdmp-cli init -a <id>`           | 初始化空目标身份；已配置时拒绝覆盖，保留 MongoDB                                                                    |
| `pnpm install`                    | 安装依赖                                                                      |
| `pnpm run dev`                    | 开发模式                                                                      |
| `pnpm run build`                  | 打包构建（本地调试）                                                          |
| `qdmp-cli build`                      | 打包构建（发布上传前必须使用）                                                |
| `qdmp-cli getMe`                      | 在项目目录检查 CLI 登录态；失效时自动提供扫码、登录 URL、账号密码三种方式 |
| `qdmp-cli login`                      | 主动打开三选一登录流程；扫码或 URL 登录成功后自动轮询并保存 Token |
| `qdmp-cli login --agent --env prod`   | Agent 登录：输出链接与 PNG 路径的 JSON 事件，等待浏览器回调或 App 扫码成功 |
| `qdmp-cli upload -d "<版本描述>"` | 上传部署；skill 自动总结当前版本变化并传入描述                                |
| `qdmp-cli upload --experience -d "<版本描述>"` | CLI 最新版；上传后自动设置本次版本为体验版并输出二维码，无需手填版本号 |
| `qdmp-cli experience --version <实际版本号>` | CLI 最新版；将已上传的开发版本设为体验版，不重新构建上传 |
| `qdmp-cli review --version <前端版本号> --auto-publish --json` | 当前 CLI 支持时提审并选择审核通过后平台自动发布；提审成功不代表已上线 |
| `qdmp-cli debug` | CLI 最新版；构建后启动 EMP 真机扫码调试，持续输出日志 |
| `qdmp-cli debug --no-build --json` | 使用已有 EMP 产物，输出二维码和设备日志的 NDJSON 事件 |

新项目使用 `qdmp-cli create <项目名>`。已有项目按[项目迁移](./knowledge/project-workflows.md#旧项目强制迁移)处理。

## 常见问题

| 问题             | 解决方案                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------- |
| 依赖安装 401/404 | 配置 npm Token                                                                              |
| qdmp-cli 未找到  | `npm install -g qdmp-cli@latest --include=optional`                                                                   |
| pnpm 未找到      | `npm install -g pnpm`                                                                       |
| 登录命令一直等待 | 在支持用户输入的前台交互终端执行；也可选择手动登录 URL，完成后 CLI 会自动继续 |
| 图片 403         | index.html 加 `<meta name="referrer" content="no-referrer">`                                |

## OpenAPI 权限申请流程

编码涉及千岛 HTTP OpenAPI 时，从实际代码调用收集接口路径和方法，并通过 qdmp-cli 的 OpenAPI 能力清单查询每个接口唯一的 `id/key`，只记录真实使用的接口。

待申请的多个 key 按稳定顺序编码为可逆的 `requiredApis` 短字符参数，并使用 `qdmp-cli openapi apply-url --env <env> --json` 生成申请链接。显式传入 --app-id 时沿用原参数优先规则，不要求与当前项目主配置一致，也不因主配置损坏而拒绝该显式目标。解码后 key 的数量、值和对应关系必须完全一致，参数需进行 URL 编码。

权限页检测到合法 `requiredApis` 后，解析唯一 key，加载对应清单，默认勾选用户尚未拥有且需要申请的接口并主动打开申请能力弹框。没有 `requiredApis` 时保持原有页面行为，不触发额外的全量 OpenAPI/ability 分页请求。

查找全部 OpenAPI 复用前端现有全量接口，不新增 BFF 接口。Redis 仅作为可选缓存，连接失败不得阻断 BFF 启动；实体及 Redis 读写逻辑放在 `model/redis`，service 层只做业务编排。
