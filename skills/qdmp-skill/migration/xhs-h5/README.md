# 小红书小工具迁移

## 迁移入口

当用户请求把小红书 H5 项目迁移为千岛小程序，先确认输入、独立验收目录、目标为 default EMP Vue3 和是否接受只迁移可转换的部分。输入接受本地目录和 ZIP。已有 Git 仓库可选对应分支的本地检出目录。微信适配器目前只提供预留入口。

使用包含 import 命令的 qdmp-cli。开发联调时使用目标分支的绝对路径执行 `node <cli>/index.js`。在待迁移源码目录之外创建验收目录的父目录。

1. 执行 `qdmp import xhs scan <输入>`。确认来源证据、调用位置、规则修订和未解析调用。把未解析项与阻塞项列给用户。确认后使用同一输入执行转换。
2. 执行 `qdmp import xhs apply <输入> --profile <Skill目录>/migration/xhs-h5/emp-vue3.json --template <官方模板目录> --output <未存在的验收目录>`。真机测试时可以加入 `--app-id <已授权的测试AppID>`。用户已同意可转换子集时加入 `--preview-partial`。
3. 在验收目录的 `miniapp/` 按官方模板安装锁定依赖，执行 `qdmp build`。构建成功且用户要求真机后，执行 `qdmp debug --no-build --json`，发二维码并监听日志。
4. 对照输入快照、CDN 规则摘要和构建标识更新验收报告。分别记录用户实际观察、Bridge 回包、阻塞和未验证项。

`--rules <文件>` 用于离线重放。取同一轮 `scan/rules.json` 的原始字节，固定摘要不符时扫描和转换都失败。在线入口保持同一个公开 CDN 文件及编入 CLI 的原始摘要。

## 本次涉及的仓库与改造

```mermaid
flowchart LR
  U[用户确认输入与迁移范围] --> S[qdmp-skill 编排与选择迁移规则]
  S --> I[qdmp-cli 统一目录和 ZIP 输入]
  R[qdmp-api-rules 已有 API 规则 CDN] --> P[qdmp-cli 校验固定摘要并逐调用匹配]
  I --> P
  P --> G[按 Skill 的事件和 UI 规则生成 EMP]
  G --> B[qdmp-cli 构建与局域网扫码]
  B --> E[逐项更新验收报告]
```

| 仓库 | 本次改造点 | 职责区别 |
| --- | --- | --- |
| `qdmp-skill` | 在 `SKILL.md` 增加导入分流。在 `migration/xhs-h5/` 维护声明式页面、事件绑定规则、验收夹具及手工流程。 | 负责用户确认、业务判断、控制可转换范围和验收。事件和 UI 规则随 Skill 管理。 |
| `qdmp-cli` | 新增 `import xhs scan/apply`。校验规则原始字节、归一目录与 ZIP、识别调用并生成证据文件。复用现有 `build`、`debug`。微信预留 `import wechat`。 | 执行确定性操作。根据 API 包状态和本地处理器判定可生成调用，接收 Skill 的事件与 UI 映射。 |
| `qdmp-api-rules` | 提供已公开的 41 条 API 数据与阻塞状态。MVP 直接读取已核定摘要的 JSON。 | 维护两端 API 契约和转换规则。后续签名 canary 替换的是 CLI 的取包环节，迁移编排和事件/UI 映射沿用同一入口。 |


## 本期声明式 H5 范围

夹具 `fixtures/field-card` 是「散步观察卡」，使用 `index.html`、`style.css`、`workflow.js`、`browser.js`。通过 `data-field`、`data-output`、`data-action` 和 `data-needs` 描述界面和业务依赖。普通 H5 可扫描。需要移植的复杂布局、未解析代码或目标平台缺失能力保留明确诊断，交由 Skill 分析后再投入对应适配。

迁移入口维护事件与 UI 映射。按钮动作映射到 Taro Vue 的 `@tap`，输入映射到 `@input` 和 `event.detail.value`。CLI 用 CDN API 规则与本地已实现的处理器交集确定是否可以生成。依赖阻塞 API 的交互不会生成到 EMP 页面。当前 `saveFile` 的动作继续阻塞。 [EMP 事件与真机验收](../../knowledge/emp-events.md)

## 验收产物

| 路径 | 内容 |
| --- | --- |
| `source/` | 参与迁移的独立源码快照 |
| `scan/scan.json`、`scan/rules.json` | 确定性的识别报告及规则包原始字节 |
| `miniapp/` | 生成的 EMP 工程 |
| `evidence/coverage.json` | 逐 API 转换结果和构建标识，真机证据另记录 |
| `provenance.json` | 导入方式、源码指纹、API 规则与事件/UI 规则摘要 |

目录与 ZIP 的 `inputType` 各自保留。等价验收比较源码指纹、逐调用结果、生成工程源码、EMP 产物和规则摘要。真机用例与验收记录见 [覆盖报告](coverage.md)。
