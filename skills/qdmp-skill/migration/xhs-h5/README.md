# 小红书小工具迁移

## 迁移入口

当用户请求把小红书 H5 项目迁移为千岛小程序，先确认输入、独立验收目录、目标为 default EMP Vue3 和是否接受只迁移可转换的部分。输入接受本地目录和 ZIP。已有 Git 仓库可选对应分支的本地检出目录。微信适配器目前只提供预留入口。

使用包含 import 命令的 qdmp-cli。独立选择已审核的官方模板。扫描只读取源码，生成时拦截未映射宿主、动态加载及非本地样式。生成项目仍需审阅后再构建和试跑，避免执行来源不明的业务代码。开发联调时使用目标分支的绝对路径执行 `node <cli>/index.js`。在待迁移源码目录之外创建验收目录的父目录。

1. 执行 `qdmp import xhs scan <输入>`。确认来源证据、调用位置、规则修订和未解析调用。把 `capabilityGaps` 中的 API、受影响的业务入口、原因和源码位置列给用户，一并说明云服务前置条件。
2. 执行 `qdmp import xhs apply <输入> --profile <Skill目录>/migration/xhs-h5/emp-vue3.json --template <官方模板目录> --output <未存在的验收目录>`。未提供 AppID 时照常生成代码，包含可转换的云存储后端，报告记为 `required-for-deployment`。已有 AppID 时可带 `--app-id`。用户接受带能力提示的验收版后可加 `--preview-partial`。
3. 在验收目录的 `miniapp/` 按锁文件安装依赖，执行 `qdmp build`。命中云存储时运行本地契约和数据库用例。到这里可以先交付迁移代码、构建产物和能力缺口。
4. 用户要继续真机或发布时，再使用已提供的 AppID，或引导用户输入现有 AppID，也可先在[千岛开放平台创建小程序](https://open.qiandao.com/create-app)。在 `miniapp/` 执行 `qdmp init -a <AppID>` 核验并绑定，然后重新构建。绑定只更新项目配置，沿用原迁移目录和规则快照。只要求代码迁移时可以止于上一步。
5. 云存储真机验收默认准备开发后端和开发库。仅明确正式上线时准备正式后端和正式库。同一个 AppID 可以分别完成两套准备。只读检查后，由 CLI 按当前环境申请缺失资源并保存配置。开发后端部署通过后使用 `qdmp debug --backend-deployment <deploymentId> --env prod --json` 构建预览包、发二维码并监听日志。这里的 `--env prod` 指正式平台登录身份，后端走指定的开发部署。
6. 对照输入快照、CDN 规则摘要和构建标识更新验收报告。逐项记录实际效果、Bridge 回包、能力缺口和未验证项。

`--rules <文件>` 用于离线重放。取同一轮 `scan/rules.json` 的原始字节，固定摘要不符时扫描和转换都失败。在线入口保持同一个公开 CDN 文件及编入 CLI 的原始摘要。

分项原因、候选适配边界及真机用例见 [API 阻塞复核](blocked-api-review.md)。命中同账号跨设备保存等云存储场景时，默认生成 EMP 的四项云 API 适配和托管 MongoDB 业务后端。见 [云存储语义转换](cloud-storage.md)。

## 本次涉及的仓库与改造

```mermaid
flowchart LR
  U[用户确认输入与迁移范围] --> S[qdmp-skill 编排与选择迁移规则]
  S --> I[qdmp-cli 统一目录和 ZIP 输入]
  R[qdmp-api-rules 已有 API 规则 CDN] --> P[qdmp-cli 校验固定摘要并逐调用匹配]
  I --> P
  P --> G[按 Skill 的事件和 UI 规则生成 EMP]
  G --> B[本地构建和初步验收 可无 AppID]
  B --> E[交付迁移代码和能力清单]
  B --> A[需要真机或发布时绑定 AppID]
  A --> D[有云存储时按目标环境检查并申请资源]
  A --> V[纯前端直接进入对应的验收流程]
  D --> V
  V --> RPT[逐项更新真机覆盖报告]
```

| 仓库 | 本次改造点 | 职责区别 |
| --- | --- | --- |
| `qdmp-skill` | 在 `SKILL.md` 增加导入分流。在 `migration/xhs-h5/` 维护声明式页面、事件绑定规则、验收夹具及手工流程。 | 负责用户确认、业务判断、控制可转换范围和验收。事件和 UI 规则随 Skill 管理。 |
| `qdmp-cli` | 新增 `import xhs scan/apply`。校验规则原始字节、归一目录与 ZIP、识别调用并生成证据文件。复用现有 `build`、`debug`。微信预留 `import wechat`。 | 执行确定性操作。根据 API 包状态和本地处理器判定可生成调用，接收 Skill 的事件与 UI 映射。 |
| `qdmp-api-rules` | 提供已公开的 41 条 API 数据与阻塞状态。MVP 直接读取已核定摘要的 JSON。 | 维护两端 API 契约和转换规则。后续签名 canary 替换的是 CLI 的取包环节，迁移编排和事件/UI 映射沿用同一入口。 |


## 场景、API 和事件识别

扫描从本地 HTML 入口、关联脚本和本地静态导入取证。只有入口可达的小红书 SDK 调用才把项目分类为 `xhs-api-evidence`。通过 AST 解析 `window.xhs`、别名、解构与静态成员。报告保留源文件位置、规则版本、入参键和可静态确认的回包读取字段。动态成员和外部脚本保留诊断，扫描期间只读取源码。

场景通过页面元素、事件绑定、处理函数和本地辅助函数串起来。例如「保存草稿」连接到 `setStorage`，「保存图片到相册」连接到画布导出和相册保存。能证明受到保护的可选调用单列。依赖阻塞 API 的必需动作不绑定可点击事件。页面用「千岛小程序暂不支持该能力！」列出受影响入口，仍可验证可用玩法。

| 源端形式 | 自动化范围 |
| --- | --- |
| 普通单页 HTML + JS | 静态 ID 上的 `click` / `input` 监听和简单命名的 `onclick` / `oninput`。允许单个本地经典 JS 或单个内联脚本，及本地 CSS。受控映射表单值和文本回显。 |
| 业务工作流与浏览器绑定层分开 | 从明确的 DOM 绑定恢复动作、表单和回显。既有声明式 H5 标记继续兼容。 |
| 复杂事件和框架 | 多页路由、Vue/React 组件、事件委托、提交默认行为、手势和运行时新增控件在扫描或转换阶段保留待适配诊断。逐项建立已验证的适配规则后启用。 |

按钮动作映射到 Taro Vue 的 `@tap`。输入读取目标宿主 `event.detail.value`。CLI 用 CDN 规则和本地适配器交集生成业务调用。Skill 维护事件和 UI 标签映射。[EMP 事件与真机验收](../../knowledge/emp-events.md)

## 能力缺口和迁移结论

`scan` 记录 CDN 规则拦截、浏览器专用点击回调和未解析引用。一个已映射 API 可以因实际调用形态需人工适配。比如果糖三连的相册 API 已有 Bridge 规则，发布版的直接浏览器点击回调仍有 `API_BROWSER_HANDLER_REVIEW`。带阻塞的「保存菜单」还可能影响依赖该文件的「查看文件大小」，即使 `statFile` 本身已映射。

能确定影响范围时，保留源码快照、页面和可运行的交互，生成页说明能力缺口并列出原功能名。必需能力缺失的动作、仅缺少可选能力的动作分别记录实际影响。遇到动态 API 名称、无法解析的脚本或无法安全定位的事件，保留扫描位置并要求人工确认对应源码；需要支持的完整路径应通过本地构建和真机复验后再报完成。

用清单和用户确认业务是否接受当前缺口、是否要改用等价实现、或是否要等平台能力支持。配置缺失可以补齐后以相同输入重跑；云存储服务可以生成时按服务就绪验证。维护 `saveFile` 第 2 版阻塞状态，曾通过真机的受限候选也以实际 CDN 生效版本为准。

## 机型适配

EMP 生成页使用可缩放容器、输入宽度限制、长文本换行和系统安全区布局。可用时记录窗口宽高、窗口类别和方向，监听窗口变化并随页面卸载清理。设备无法返回窗口信息时沿用流式样式。定位、相册和设备反馈按 Bridge 是否存在及实际回包判定。短振、长振和常亮按[设备反馈契约](device-feedback.md)记录入口、探测及脱敏回包，振感和亮屏另行验收。

验收拆成窗口尺寸、系统安全区、横竖屏、键盘与字号、Bridge 可用性五类。窗口策略测试覆盖 320–844 px，Android、iOS、Harmony 和平板的真实布局与效果仍按 App、SDK 和设备版本分别记录。 [机型与逐项验收](coverage.md)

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

从当前迁移目录执行。在线模式读取固定摘要 CDN 规则，加入 `--rules <已核对原始规则文件>` 可离线重放。需要复用模板依赖时传 `--frontend-deps <node_modules>`，验收程序会先比较对应锁文件。自动化结果写入 `automated-coverage.json`，逐项记录 API、H5 事件和拦截证据。其中 `pendingCoverage` 记录对照场景、自动断言和真机状态。真实宿主效果见[验收报告](coverage.md)。

## 双端测试源码

每次验收保留同一批次的小红书 H5 完整源码和千岛小程序工程。H5 使用 `source/` 源码快照，可从本地静态服务器打开页面与图卡流程，宿主能力到小红书 App 验证。千岛使用 `miniapp/` 的前端和生成的业务后端，构建后按已确认的测试环境在千岛 App 验证。测试仓库可存放两端源码，以及 `scan/rules.json`、`provenance.json` 和覆盖结果，用同一源码指纹和规则摘要对照两端。

迁移规则和工具的改动范围为 `qdmp-skill`、`qdmp-cli`、对应的 CDN 内容和明确用于验收的测试项目。测试代码应使用合成数据，私有配置与凭据留在受保护的本地运行配置中。

## 验收产物

| 路径 | 内容 |
| --- | --- |
| `source/` | 参与迁移的独立源码快照 |
| `scan/scan.json`、`scan/rules.json` | 确定性的识别报告及规则包原始字节 |
| `miniapp/` | 生成的 EMP 工程 |
| `evidence/coverage.json` | 逐 API 转换结果、构建标识和设备验收状态 |
| `evidence/capability-gaps.json` | 给用户决策的能力缺口清单，含 API、规则版次、业务入口、影响、阻塞原因和源码位置 |
| `provenance.json` | 导入方式、源码指纹、API 规则与事件/UI 规则摘要 |

目录与 ZIP 的 `inputType` 各自保留。等价验收比较源码指纹、逐调用结果、生成工程源码、EMP 产物和规则摘要。真机用例与验收记录见 [覆盖报告](coverage.md)。
