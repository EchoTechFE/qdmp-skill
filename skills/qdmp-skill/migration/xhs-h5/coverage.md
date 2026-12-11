# 散步观察卡 MVP 验收

## 对照结果

| 检查项 | 结果 |
| --- | --- |
| 目录入口 | 通过。在线获取 CDN JSON 并校验固定的原始 SHA-256，生成独立验收目录。 |
| ZIP 入口 | 通过。ZIP 含一层外部目录，离线读取同一规则原始字节，生成独立验收目录。 |
| 两种入口等价 | 源码 4 个文件、扫描产物 2 个文件、EMP 工程 24 个构建前文件、覆盖 JSON 和 16 个 Taro 中间文件分别逐字节相同。来源记录保留 directory 与 zip。 |
| EMP 编译 | 两份工件均编译成功。DIMINA 编译器会产生随机作用域标识，EMP 的部分 JS/CSS 字节不同。两种输出依靠同一源码、规则、构建标识和真机行为比较。 |
| 真机 | 目录与 ZIP 各有独立局域网预览。以下状态等设备运行结果逐项更新。 |
| 回归 | CLI 116 项通过。当中新增 4 项通过。另有 8 个现有 TODO。Skill 144 项通过。 |

源码指纹 `67b96ac08c910b4972d9b2f51fe5cccd0c52dda7bab89122ec41fafc9ad32d1f`。转换构建标识 `e6160c11fb4db3516281f7cd557cee49aed31af325a83c747871da7afd3c4a29`。[CDN 规则](https://config-cdn.qiandaoapp.com/h5toMiniapp/xhsToh5Rule.json) 固定原始 SHA-256 为 `bb82ee7344cf04135f10a9177bcb6bbc72299c09312fcefb5b687c21805fbd69`。

## 逐 API 覆盖

共识别 41 项、65 处源调用，未解析调用为 0。17 项生成运行适配，其中 4 项走托管 MongoDB 后端。24 项按原规则阻塞。此处真机状态只登记本次 MVP 结果。

| API | 调用点 | 规则版本 | 生成结果 | 真机状态 |
| --- | ---: | ---: | --- | --- |
| `AI.createModel` | 1 | 1 | 阻塞 | 未调用 |
| `AI.generateText` | 1 | 1 | 阻塞 | 未调用 |
| `addCloudStorage` | 1 | 1 | 已转换。真实本机 MongoDB 新增、ID 生成、顺序和读回通过 | 待部署、待扫码 |
| `appendFile` | 1 | 1 | 阻塞 | 未调用 |
| `clearStorage` | 1 | 1 | 预览已生成 | 待验证 |
| `getFileStorageInfo` | 1 | 1 | 阻塞 | 未调用 |
| `getLaunchOptions` | 2 | 1 | 预览已生成 | 待验证 |
| `getLocation` | 1 | 1 | 预览已生成 | 待验证 |
| `getMyRank` | 1 | 1 | 阻塞 | 未调用 |
| `getRankList` | 1 | 1 | 阻塞 | 未调用 |
| `getStorage` | 6 | 1 | 预览已生成 | 待验证 |
| `getStorageInfo` | 4 | 1 | 预览已生成 | 待验证 |
| `getWindowInfo` | 2 | 1 | 预览已生成 | 待验证 |
| `interactionOpenApi` | 1 | 1 | 阻塞 | 未调用 |
| `mkdir` | 1 | 1 | 阻塞 | 未调用 |
| `offGyroscopeChange` | 1 | 1 | 阻塞 | 未调用 |
| `onGyroscopeChange` | 1 | 1 | 阻塞 | 未调用 |
| `postNote` | 1 | 1 | 阻塞 | 未调用 |
| `queryCloudStorage` | 1 | 1 | 已转换。本机点查、分页及游标作用域通过 | 待跨设备及账号隔离实测 |
| `readDir` | 1 | 1 | 阻塞 | 未调用 |
| `readFile` | 1 | 1 | 阻塞 | 未调用 |
| `removeCloudStorage` | 1 | 1 | 已转换。本机删除后读回为空、重复删除及晚到更新通过 | 待跨设备读回 |
| `removeStorage` | 4 | 1 | 预览已生成 | 待验证 |
| `rewardAuthor` | 1 | 1 | 阻塞 | 未调用 |
| `saveFile` | 1 | 2 | 阻塞 | 未调用 |
| `saveImageToPhotosAlbum` | 1 | 1 | 预览已生成 | 待验证 |
| `saveMediaToPhotosAlbum` | 1 | 1 | 阻塞 | 未调用 |
| `setCloseRetentionEnabled` | 1 | 1 | 阻塞 | 未调用 |
| `setKeepScreenOn` | 4 | 1 | 预览已生成 | 同机两入口宿主均返回 `missing-handler`，见复测 |
| `setStorage` | 5 | 1 | 预览已生成 | 待验证 |
| `share` | 2 | 1 | 阻塞 | 未调用 |
| `startGyroscope` | 1 | 1 | 阻塞 | 未调用 |
| `statFile` | 1 | 1 | 阻塞 | 未调用 |
| `stopGyroscope` | 1 | 1 | 阻塞 | 未调用 |
| `submitScore` | 1 | 1 | 阻塞 | 未调用 |
| `unlink` | 2 | 1 | 阻塞 | 未调用 |
| `updateCloudStorage` | 1 | 1 | 已转换。本机整段替换、旧字段移除及部分失败通过 | 待跨设备读回 |
| `vibrateLong` | 2 | 1 | 预览已生成 | 同机两入口宿主均返回 `missing-handler`，见复测 |
| `vibrateShort` | 2 | 1 | 预览已生成 | 同机两入口宿主均返回 `missing-handler`，见复测 |
| `writeFile` | 1 | 1 | 阻塞 | 未调用 |
| `writeTempFile` | 1 | 1 | 预览已生成 | 待验证 |

## 真机预览包

| 输入 | 预览包 SHA-256 | 已确认的结果 |
| --- | --- | --- |
| 目录 | `fd9040f95cf67329750383cf58c219624d17641f250c704eea495cc8f454673d` | 本机 ZIP 读回和 SHA-256 核对通过。 |
| ZIP | `184947b503e5c502b79a7c56c127f34832af94fc44bd57e40c4e96162d93d9c0` | 本机 ZIP 读回和 SHA-256 核对通过。 |

## 真机核对动作

先编辑标题并保存草稿，改成另一个标题后恢复，核对原文。查看容量，再主动请求定位。开始并结束观察，核对画布图卡，保存后到系统相册确认。余下分别检查窗口、启动、短振、长振、常亮、按键删除和清空隔离键。清空仅在宿主键清单都属于本工具时可执行。

`saveFile` 第 2 版继续阻塞，报告保留其调用点，EMP 页面没有「归档观察文件」动作。微信入口返回适配器预留状态。

## 场景与无标记 H5 复验

| 输入 | 静态识别 | 转换和构建 |
| --- | --- | --- |
| 无迁移标记「散步观察卡」本地目录 | 41 个 API、65 处调用、36 个事件、33 个有 API 依赖的场景，未解析 API 调用为 0。 | 17 项生成适配，含 4 项云存储。24 项仍阻塞，EMP 编译成功。 |
| 同一无标记样本 ZIP | 与本地目录的源码指纹、扫描报告、事件和场景结果逐字节相同。 | 生成工程、覆盖报告和 16 个 Taro 中间文件逐字节相同。EMP 编译成功。 |
| 普通 HTML＋JS「散步草稿」 | 识别 4 个 DOM 事件、3 个场景及 3 次小红书 API 调用。 | 自动生成 EMP 并编译成功。生成的业务代码在宿主替身中通过输入、保存、恢复和容量回放。 |
| 原声明式「散步观察卡」 | 原识别与声明兼容。 | 已复验生成入口。 |

无标记「散步观察卡」中，18 个事件为转换候选，17 个因必需 API 阻塞，1 个生命周期绑定待核对。下表展示由业务回调追踪得到的依赖。

| 场景 | 静态依赖 | 结果 |
| --- | --- | --- |
| 保存、恢复、查看容量 | 分别追到 `setStorage`、`getStorage`、`getStorageInfo` | 生成预览 |
| 主动定位 | `getLocation` | 生成预览 |
| 保存图卡到相册 | 辅助函数内的 `writeTempFile`，以及 `saveImageToPhotosAlbum` | 生成预览 |
| 归档观察 | 文件流程含 `saveFile` 第 2 版 | 阻塞。归档按钮未生成 |
| 开始观察 | 陀螺仪、常亮、短振由本地受保护回调按可用性执行 | 核心动作生成，可选能力仍按各自规则 |

## 机型与宿主验收范围

| 维度 | 当前证据 | 真机仍需核对 |
| --- | --- | --- |
| 窗口与方向 | 320、375、414、430、768、844 px 窗口分类测试通过。生成产物含窗口读取和支持时的监听、卸载。 | Android 窄屏和大屏、iOS、Harmony、平板及横屏实效。 |
| 安全区与宽度 | 生成页含左、右、底部安全区与内容、输入、画布最大宽度约束。编译成功。 | 手势条和刘海不遮挡、画布比例、滚动至页尾。 |
| 输入与字号 | 普通 H5 输入事件通过适配与宿主替身回放。生成页含换行与流式布局。 | 键盘覆盖、最大字号、多行输入和长标题。 |
| Bridge 差异 | 窗口 API 缺失用流式布局，已测不影响启动。每项业务能力保留实际宿主回包。 | 分别记录各 OS 和 App/SDK 下的权限、回包及用户效果。 |

本轮 CLI 125 项通过，8 项现有 TODO。Skill 144 项通过。无标记「散步观察卡」的新真机预览包已读回，ZIP 校验通过，SHA-256 为 `bd87d43155ab867240b17201aa260d26e8baa1a95b2916564495bc91d6e0cedf`。新构建的设备连接、布局和业务效果按实际扫码结果登记。

## 测试项目自动覆盖复验

已从 `feat/h5-to-miniapp` 的本地工作树重跑。在线读取 CDN 固定摘要后，目录、ZIP 和普通 HTML＋JS 三份 EMP 工程均编译成功。离线重放取得相同的 API 和事件分类。目录与 ZIP 的源码、扫描、生成报告和 Taro 中间文件一致。

| 范围 | 自动验收结果 | 证据边界 |
| --- | --- | --- |
| 41 项 API | 41/41 均从入口可达调用中识别并匹配状态。 | 使用固定版本的测试项目和规则包。 |
| 13 项可转换 API | 13/13 执行了生成后的业务代码，检查原生调用参数、回包、有副作用的动作和拒绝分支。 | 使用宿主替身。 |
| 24 项阻塞 API | 24/24 保留原阻塞分类，依赖这些 API 的 13 个动作未生成。 | 包括 `saveFile` 第 2 版。 |
| 4 项云存储 API | 生成的 EMP 工作流经 HTTP 调用 Go 路由，真实本机 MongoDB 读写通过。覆盖两个模拟设备、两账号和跨 AppID 隔离。 | 使用合成宿主和换票响应，千岛真机及托管数据库读写另计。 |
| 36 个 H5 事件 | 22 个受支持事件逐一回放，其中 4 个云存储动作已生成并执行。13 个阻塞事件没有生成绑定，1 个生命周期事件验证卸载和释放常亮。 | 生命周期的真实 App 分发仍待验证。 |
| 机型布局 | 6 组窗口尺寸模拟和宿主窗口 API 缺失的回退测试通过。 | Android、iOS、Harmony、平板的业务实效各自等待真机证据。 |
| 规则降级和输入 | 摘要不符、ZIP 路径冲突、未确认部分转换均拒绝。微信保持接口预留。 | 未触发发布。 |

本轮使用固定摘要原始文件离线重放，目录、ZIP 和普通 H5 的三份 EMP 编译通过。目录与 ZIP 生成的 Go 后端源文件一致。验收 App `echohkf8pqll1bb959fs` 的托管 MongoDB 由 `NotFound` 变为 `Running`。获授权后已下发凭据，保存在本地验收工程权限为 `0600` 的主配置，随后独立只读预检返回 `ready`。绑定该 AppID 的 EMP 预览工程在本地构建通过，产物凭据扫描通过。CLI 全量回归 131 项通过，8 项已有 TODO。按用户确认暂停部署，千岛登录实效、托管库连通及真机跨设备结果均待验证。

自动验收清单见 [API 用例](fixtures/acceptance/api-cases.json) 和 [运行入口](fixtures/acceptance/run.mjs)。


## 文件阻塞修复候选

逐项结论见 [API 阻塞复核](blocked-api-review.md)。公开 MVP 回归继续覆盖 41 项，其中 13 项宿主替身通过、4 项云存储通过本机 MongoDB 联调、24 项保持阻塞。隔离文件候选覆盖 `mkdir`、`writeFile`、`appendFile`、`readFile`、`unlink` 五项受限操作。候选规则包共 18 项预览、23 项原始阻塞记录。CLI 读取后报告 18 项预览、4 项云服务接入、19 项仍阻塞。新候选 SHA-256 为 `636f0bcdd3fa99b7ed6d2d659f2f8f2a8c1d4320e09a35afa3a10c92a2a6bec2`，真机预览包 SHA-256 为 `74be8998c4ef86ec9cd648f0ff651915cb0a412f842e6d127e2f2ca1b8ba7c3b`。

本次验证包括原生回包读回、UTF-8 字节数、路径越界、旧文件拒绝覆盖、分片和 Base64 拦截、权限失败及删除读回。宿主替身与 EMP 构建均通过。候选真机执行待验证。现有正式 CDN 文件和规则固定摘要保持原用途。

## 重新生成的 Hono 开发 Runtime

- CLI 核对 CDN v0.1.1 的原始 SHA-256。目录在线转换和 ZIP 离线转换的源码及后端指纹一致，均生成 Hono 开发 Runtime 的四条云存储路由。
- 两份生成产物均通过开发 Worker 编译和本机 MongoDB 集成测试。登录使用合成换票，覆盖新增、查询、整段替换后读回、异账号隔离和删除后查空。
- 指定开发 App 的重新生成版通过 Android 真机复测。日志确认新增读回一致、列表返回 1 条、整段替换后按 ID 读回一致、删除后的独立列表查询返回 0 条。新文案由操作者确认，替换与删除之间的独立恢复查询未进入本轮日志。

## Android 设备反馈双入口复测

2026-12-11 用同一台 vivo V2302A（Android 16、千岛 6.71.0、SDK 1.0.61）运行 `QD-BRIDGE-MINIMAL-1`。局域网 `develop` 与临时体验版 `trial` 使用相同的 5 个程序文件。`main/logic.js` 的 SHA-256 为 `7ef84f823c3df9df726f13fd7c61391179a49c3a71020b84640e4b3437801a81`。同一设备和客户端上，窗口数据有效，轻提示回调通过。

| API 与入参 | develop | trial | 真机效果 |
| --- | --- | --- | --- |
| `vibrateShort`，`type: light` | 2 次 `missing-handler` | 1 次 `missing-handler` | 本轮振感未独立验证 |
| `vibrateShort`，`type: heavy` | 1 次 `missing-handler` | 1 次 `missing-handler` | 本轮振感未独立验证 |
| `vibrateLong`，无业务入参 | 1 次 `missing-handler` | 1 次 `missing-handler` | 本轮振感未独立验证 |
| `setKeepScreenOn`，`true` | 1 次 `missing-handler` | 1 次 `missing-handler` | 开启失败，45 秒持续亮屏未验证 |
| `setKeepScreenOn`，`false` | 1 次 `missing-handler` | 1 次 `missing-handler` | 本轮自动熄屏未独立验证 |

两端方法均存在，`canIUse=false` 并进入失败回调。未返回数字错误码，`complete` 无有效负载。本批结论适用于上述宿主组合。测试 App 已恢复体验版 2 并读回原始 ZIP 摘要确认。三项在转换时仍生成条件适配；真机失败单列。小红书 API 规则包 v0.1.1 共 41 条，读回原始 SHA-256 为 `fd7ea100a1f4dda8c3b839df3b59bdd4df5813bfddf01a3918bcb75ad6b6fbde`，CLI 识别 13 项 Bridge 适配、4 项云接入和 24 项阻塞。`saveFile` 修订 2 仍为 `blocked`。[调用与验收规范](../../knowledge/bridge-api-guide.md#振动与屏幕常亮)
