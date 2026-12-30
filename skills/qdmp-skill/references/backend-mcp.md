# 后端正式发布 MCP 工具契约

本清单记录 QDMP 后端发布工具的参数与调用边界。MCP/API 服务由平台实现，CLI 负责调用并返回事实，Skill 负责编排、审查和验收。生产验收使用 `qdmp-cli backend inspect --version <本次发布版本> --json`，由 CLI 调用本清单中的固定正式端点，返回脱敏证据。Agent 不通过临时脚本或宿主工具参数转发生产 AppSecret。运行时先检查命令可用性，证据缺失时保留未验证状态。

## 连接与凭据

| MCP 服务 | HTTP 地址 | 作用 |
| --- | --- | --- |
| `qdmp-gitlab` | `https://openapi.qiandao.com/gitlab/mcp` | 仓库、diff、版本、正式发布及 Pipeline |
| `qdmp-aliyun` | `https://openapi.qiandao.com/aliyun/mcp` | 运行版本和生产日志 |

在实际宿主分别配置。Claude Code：

```bash
claude mcp add --transport http qdmp-gitlab https://openapi.qiandao.com/gitlab/mcp
claude mcp add --transport http qdmp-aliyun https://openapi.qiandao.com/aliyun/mcp
```

Codex 的对应入口为 `codex mcp add qdmp-gitlab --url https://openapi.qiandao.com/gitlab/mcp` 和 `codex mcp add qdmp-aliyun --url https://openapi.qiandao.com/aliyun/mcp`；Qoder 使用其 MCP 配置入口。注册前检查当前宿主已有配置，避免重复创建。无需登录浏览器来完成这些后端调用。

以下工具的公共必填参数为 `appId: string` 和 `token: string`。应用身份取自项目的 `qdmp-config.json`。`token` 是对应环境的开放平台开发者登录 JWT。正式发布和验收通过 CLI 校验并使用生产登录态。后端部署前须完成[模板变量检查](../knowledge/project-workflows.md#后端应用凭据检查)，工具参数和归档均不得包含明文 AppSecret。工具清单仅列额外字段，`?` 表示可选。按实际宿主提供的工具标识和 schema 调用。

## 工具清单

| 工具名 | 额外参数 | 行为与约束 |
| --- | --- | --- |
| `qdmp_gitlab_repo_exists` | 无 | 检查仓库初始化状态。 |
| `qdmp_gitlab_init_repo` | `appName: string`、`runtime: string` | 写入：初始化仓库。平台契约接受 `go` / `nodejs22` / `python312`；当前 CLI 发布适配支持 `go` / `nodejs22`，按规范化 `config.runtime` 传入。Python 尚无本 CLI 适配，不能自动改为 Go。默认遇到已有仓库 runtime 不符时停止；用户已明确授权语言切换时，可用此工具更新 runtime，随后回读确认并验收新部署。 |
| `qdmp_gitlab_list_versions` | 无 | 查询已发布版本，用于版本唯一性及并发检查。 |
| `qdmp_gitlab_get_version` | `version: string` | 获取指定 `vX.Y.Z` 的真实详情。 |
| `qdmp_gitlab_diff` | `ref?: string`、`version?: string` | 可选审查：比较已上传归档与远端；默认分别为 `master`、`temp-diff`，选用时显式传入。默认直接部署不调用。 |
| `qdmp_gitlab_publish` | `version: string`、`description?: string` | 写入：推送已上传代码并触发 CI/CD。Skill 必须传具体说明；只调用一次，结果不明先查状态。 |
| `qdmp_gitlab_pipeline_status` | `version: string` | 查询并推进发布状态；成功时会自动更新日志并合并分支，具有写入副作用，不能作为纯只读查询描述。 |
| `qdmp_gitlab_pipeline_logs` | `version: string` | 查询本次构建与部署日志；核对 build、deploy 和 rollout 证据。 |
| `qdmp_gitlab_rollback` | `version: string` | 写入：重新触发目标历史版本的 CI/CD，仍须验收正式 rollout。 |
| `qdmp_k8s_deployed_version` | 无 | 通过镜像 tag 查询运行版本；不能单独证明部署成功或两个副本均 Ready。 |
| `qdmp_k8s_logs` | `environment?: "production"`、`type?: string`、`duration?: string`、`limit?: number` | 正式流程显式传 `environment="production"`；`type` 为 `all` / `startup` / `error`，`duration` 为 `5m` / `30m` / `1h` / `6h` / `24h`，默认 `30m`；条数默认及最大均为 100。 |

本清单只描述生产参数，不将工具的开发环境扩展带入小程序生产模板。runtime 枚举仅确认 MCP 接口接受该运行时，不能代替某个应用的构建和启动验收。K8s Ready 检查没有独立工具在此清单中，使用实际 deploy Job 日志证据；工具未提供的字段不能自行补造。当前也没有通用 KENV / GitLab 变量写入 MCP，不能声称 `publish` 会自动配置全部运行变量。Go / Node 的变量由打包器分别注入私有 Go 副本或生成 `.qdmp-runtime-config.json`，与 MCP 发布同字节归档配合。

## 归档上传

归档上传使用独立的生产 HTTP 端点。表单包含以下四个字段。

```text
POST https://openapi.qiandao.com/gitlab-mcp/upload
multipart/form-data: appId, token, version, file
```

正式上传使用 CLI 0.1.41 或更新的稳定版。部署预检返回 `ready` 后，CLI 校验生产开放平台登录态，并把已验证的 JWT 填入 `token` 字段。收到 `auth_required` 时，按[对话登录](../knowledge/agent-login.md)执行 `qdmp-cli login --agent --env prod`，登录成功后重试原命令。凭据由 CLI 处理，真实 JWT 不进入命令参数、日志或对话。

默认 `qdmp-cli backend deploy --description "<说明>" --json` 内部构建当前最新代码、生成并校验归档与配置摘要，再直接上传正式 `vX.Y.Z` 并 publish。默认不使用 `temp-diff` 或 reviewDigest；需要可选 diff 审查时才加 `--review`。独立上传支持 `temp-diff` 或已选定的正式版本。若还没有已验证的归档，先运行 `qdmp-cli backend package --json`，再使用返回的路径和 SHA-256 上传。

同一 AppID 的正式上传和 `temp-diff` 槽位均是共享远端状态，当前 API 不提供分布式锁或远端归档 hash；全流程须单发布者串行，reviewDigest 不能保证跨机器并发隔离。成功响应须为合法 JSON 且 `message="ok"`，按实际响应检查 `size`；HTTP 失败、非 JSON 或业务失败立即停止。CLI 内部核对归档 SHA-256 和 manifest 的 configSha256；模板引用、MongoDB 或后端 variables 变化须重新构建，仅选用审查时才重新审查。避免将秘密直接放入 shell 参数：

```bash
qdmp-cli backend upload --archive <ZIP路径> --sha256 <已验证摘要> --version temp-diff --json
qdmp-cli backend upload --archive <同一ZIP路径> --sha256 <同一摘要> --version <vX.Y.Z> --json
```

独立上传返回 `uploaded=true` 表示归档已被生产接口接收。完整发布由 `backend deploy` 触发，再按[上线验收](../knowledge/backend-production.md#上线验收与失败处理)核对 Pipeline 和运行版本。

用户命令固定使用上述正式平台端点；不提供服务地址切换参数，不能从项目 .mcp.json 推导其他上传主机并发送秘密。

完整编排与验收见 [稳定后端模板与正式发布](../knowledge/backend-production.md)。
