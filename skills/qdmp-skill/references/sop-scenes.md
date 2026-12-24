# 千岛小程序场景清单

按当前动作选择场景。表内命令省略 `qdmp-cli` 前缀，方括号表示按条件执行的步骤。仅包含 CLI 命令的场景需要生成关联标识。

## 账号和工程
依据 [登录](../knowledge/agent-login.md)、[项目流程](../knowledge/project-workflows.md)、[路由](../SKILL.md)。

| 编号 | 场景 | 入口与执行顺序 | 完成依据或停止条件 |
|---|---|---|---|
| account | 查询身份 | 已知工程 → `getMe` | 查到目标环境身份。无配置先说明限制 |
| login | 登录 | 明确登录或认证失效 → `login` 使用 --agent → 立即展示入口 → 等待回调 | 收到成功事件才恢复原任务，取消或超时停止 |
| logout | 退出账号 | 明确退出 → `logout` | 本地目标登录态清除 |
| locate | 项目定位 | 检查依赖 → 识别根目录和工程形态 → 读取公开配置 | 多候选先选定，旧结构转迁移 |
| templates | 查询模板 | `list` → 展示可用模板 | 不创建项目 |
| create | 初始化新项目 | 确认目标目录 → `create` → 核对目录、依赖栈和模板 | 可空 AppID 交付，目录冲突停止 |
| bind | 绑定应用 | 核实空目标和 AppID → `init` → 核验配置 | 有绑定不覆盖，保留数据库配置 |
| config_init | 初始化配置 | 缺主配置 → `config init` → 复核 | 不代表已迁移 |
| config_sync | 同步公开配置 | 需兼容文件 → `config sync` → 核对公开字段 | 日常构建不强制 |
| legacy_check | 旧项目检查 | 发现旧布局 → `config migrate` 带 --check → 列冲突 | 只读，冲突先处理 |
| legacy_apply | 旧项目迁移 | 盘点通过 → `config migrate` 执行 → 校验 EMP → 分开核对后端契约 | 前端阻塞不能继续构建，后端独立验收 |
| backend_init | 添加后端 | 已迁移纯前端 → `backend init` → 校验 Go 模板 | 已有后端停止 |

## 需求、修复与本地开发
依据 [需求生命周期](../knowledge/prd-lifecycle.md)、[开发指南](../knowledge/development-guide.md)、[权限申请](../SKILL.md#openapi-权限申请流程)。

| 编号 | 场景 | 入口与执行顺序 | 完成依据或停止条件 |
|---|---|---|---|
| prd_inventory | 需求盘点 | 定位 → 查历史版本和差异 → [用户要求收敛时合并归档] | 给出有效版本和冲突，纯文档不启动 CLI |
| requirement | 新建或变更需求 | 盘点 → 明确角色、范围和验收用例 → 确认 → 更新 PRD | 关键决策未定则等待 |
| reproduce | 缺陷定位 | 明确预期和实际 → 复现 → 收集最小证据 → 定位影响 | 不能复现时注明证据缺口 |
| repair | 缺陷修复 | 确认根因 → 补失败用例 → 最小修改 → 复测 | 原问题消失且相关用例通过，需求变化转需求确认 |
| schema | 数据建模 | 明确所有权、读写和隔离 → 设计集合、索引和校验 → 评审 | 无数据库操作授权不改线上数据 |
| frontend_dev | 前端开发 | 确认交互与接口 → 实现页面和异常态 → 组件测试 | 对照交互验收，原生效果留真机 |
| backend_dev | 后端开发 | 核对契约 → 实现鉴权与业务 → 本地测试 | 通过后按范围转开发部署，仅本地则结束 |
| api_inventory | 接口盘点 | 从真实调用提取方法和路径 → 映射唯一 key → 核对清单 | 无唯一映射不猜测 |
| api_apply | 申请链接 | 核对目标 → `openapi apply-url` → 核验链接和 key | 生成链接即止，缺身份或 AppID 等待 |
| api_verify | 权限验收 | 等待审批 → 核对应用权限 → [用户授权] → 接口验证 | 链接、审批、用户授权与调用成功分开记录 |
| local_dev | 本地运行 | 按项目形态检查服务地址 → 启动项目脚本 → 核验页面 | 纯前端不生成后端 |
| build | 前端构建 | 检查前端依赖 → `build` → 核对 EMP 产物 | 构建失败禁止上传 |
| regression | 需求回归 | 按用例验证主路径、异常和边界 → 汇总证据 | 未验证项单列，不以编译通过替代 |
| post_preview | 发帖效果预览 | 选择图片 → 本地预览 → 对比标签位置 | 本地交付，不登录或真实发帖 |

## 外部迁移和调试
依据 [小红书迁移](../migration/xhs-h5/README.md)、[云存储](../migration/xhs-h5/cloud-storage.md)、[真机联调](../knowledge/project-workflows.md#开发后端与真机联调)。

| 编号 | 场景 | 入口与执行顺序 | 完成依据或停止条件 |
|---|---|---|---|
| xhs_scan | 小红书扫描 | 确认源码、独立目录和转换范围 → `import xhs scan` → 展示缺口 | 未映射能力和部分转换需先确认 |
| xhs_apply | 小红书生成 | 检查模板和规则 → `import xhs apply` → 审阅产物和差异 | 输出目录须不存在，允许缺 AppID |
| xhs_verify | 迁移验收 | 核对构建与规则快照 → [云存储契约测试] → 逐项展示操作差异和清单 | 列明未支持及待决定项，真机另验 |
| dev_prepare | 开发后端预检 | 检查 CLI 能力 → `deploy prepare` 指定 dev 和 backend → [补资源后复查] | 只在 ready 后继续，不降级为正式部署 |
| dev_deploy | 开发后端发布 | 开发预检通过 → `backend deploy` 指定 dev | 取得本次 deploymentId |
| dev_inspect | 开发后端验收 | `backend inspect` 指定 dev 和本次版本 → 核对注入和健康 | 版本不符或缺证据停止联调 |
| debug | 真机调试 | 确认模式 → `debug` 内建构建或复用有效包 → 展示二维码 → 等连接 | 联调绑定已验收 deploymentId，独立扫码不发后端 |
| device_verify | 真机验证 | 手机连接 → 逐项操作 → 核对 Bridge 回包、日志和界面 | 仅出码或用户中断不计通过 |

## 正式交付、运维和反馈
依据 [部署规则](../knowledge/project-workflows.md#流程四打包部署)、[后端验收](../knowledge/backend-production.md)、[工单](./work-tickets.md)。

| 编号 | 场景 | 入口与执行顺序 | 完成依据或停止条件 |
|---|---|---|---|
| prepare | 正式预检 | 确定范围 → `deploy prepare` 首次只读 → [补配置或登录后重查] → 核对授权和代码范围 | ready 且有本次授权才发布，旧 CLI 前端兼容按原指引 |
| package | 后端打包 | `backend package` → 核对归档和摘要 | 只打包 |
| archive | 上传归档 | 预检通过 → 核对版本与摘要 → `backend upload` | 归档回执不代表运行 |
| diff | 发布前审查 | `backend deploy` 带 --review → 审查脱敏 diff | 只审查，等待继续决定 |
| deploy | 后端正式发布 | 正式预检通过 → [审查通过] → `backend deploy` → 记录目标版本 | 发布已受理，等待验收 |
| inspect | 后端上线验收 | `backend inspect` 查询本次版本 → 核对流水线、两新副本、版本与健康 | 缺证据或失败停止前端 |
| upload | 前端上传 | 预检、描述、构建、身份通过 → `upload` → 核对版本 | 上传回执，不等于上线 |
| upload_trial | 上传并设体验版 | 同上传前置 → `upload` 带 --experience → 核对体验版本和二维码 | 设置失败先查已上传版本，避免重复上传 |
| trial | 已有版本设体验 | 核实已上传版本 → `experience` → 核对二维码 | 不重新构建上传 |
| review | 提审 | 预检与授权通过 → 核对版本和自动发布选择 → `review` | 提交受理不等于审核通过 |
| live | 前端上线验收 | 查审核状态 → 核对发布结果 → 验证线上版本和关键入口 | 待审、拒绝及未发布分列 |
| versions | 版本查询 | 选择应用和环境 → 查历史 → 核对目标版本 | 保留来源，查不到不推断 |
| status | 状态查询 | 查部署记录 → 核对当前运行版本和健康 | 区分发布中和已运行 |
| logs | 日志排查 | 定位环境和版本 → 限时段查日志 → 脱敏定位 | 不上报日志内容 |
| rollback | 回滚 | 核对版本和影响 → 确认授权 → 执行回滚 → 复查健康 | 以实际恢复版本为准 |
| ticket_prepare | 工单草稿 | 触发反馈 → `work-ticket prepare` → 展示脱敏正文与附件 | 仅本地，等待明确确认 |
| ticket_submit | 工单提交 | 确认同一份草稿 → `work-ticket submit` → 查回执 | 超时先核实，不盲重发 |
| ticket_discard | 工单作废 | 拒绝、跳过或取消 → `work-ticket discard` | 作废后不可提交，沉默不提交 |

## 组合流程

- 登录恢复：原步骤认证失败 → login → [有项目时 account] → 原步骤重试。保留原步骤实例，写操作先核对是否已生效。
- 新建：templates（可选）→ create → [bind] → requirement → [schema] → frontend_dev 与 backend_dev 按需并行 → build → regression。
- 修复：locate → reproduce → [需求变化时 requirement] → repair → [涉及前端时 build] → regression → [涉及后端且非仅本地时开发链]。
- 旧工程：locate → legacy_check → [需要时 legacy_apply] → build → [后端契约验收]。
- 小红书：xhs_scan → xhs_apply → 安装锁定依赖 → build → xhs_verify。继续真机时 [未绑定时 bind] → build → [含云存储时开发链] → debug → device_verify。
- 开发链：dev_prepare → dev_deploy → dev_inspect。独立真机只需 debug → device_verify。
- 申请接口：api_inventory → api_apply → 用户提交申请 → api_verify。缺权限不循环重试。
- 全栈正式：prepare → [diff] → deploy → inspect → 核对后端地址与版本描述 → build → [account] → upload → [review] → [live]。仅后端止于 inspect，仅前端省去后端段。仅上传归档走 prepare → package（已有归档可省）→ archive。
- 体验版：当前代码走前端上传路径，将 upload 替换为 upload_trial。已有版本直接 trial。已有版本提审走 prepare → review。
- 工单：ticket_prepare → 明确同意走 ticket_submit，拒绝走 ticket_discard。故障定位可组合 status、versions、logs，回滚须单独授权。
