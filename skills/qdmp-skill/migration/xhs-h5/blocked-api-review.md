# API 阻塞复核与文件候选

## v0.1.5 已验收候选的 17 项阻塞

四项陀螺仪已从 H5 转换成 EMP 并通过 Android R2 复测。v0.1.5 覆盖清单为下表中除陀螺仪一行之外的 17 项。`saveFile` 修订 2 继续阻塞。CLI 在线默认已切到 v0.1.5。[逐项真机结果](coverage.md#四项陀螺仪已通过-android-真机验收--v015)

## CDN v0.1.4 历史阻塞

原始规则共有 41 项，16 项预览、25 项阻塞。CLI 为其中 4 项云存储生成千岛登录和托管 MongoDB 适配，余下 21 项继续拦截。已验证的候选只用于确认表中对应语义。独占缓存、振动、常亮等已有映射按各自真机结果登记。

| 场景 | 仍阻塞的 API | 具体边界 |
| --- | --- | --- |
| 隔离文件 | `mkdir`、`writeFile`、`appendFile`、`readFile`、`readDir`、`unlink` | 候选只有受限路径、文本或列表操作。递归、覆盖、分片、编码和目录列表等完整契约未启用。 |
| 陀螺仪 | `onGyroscopeChange`、`offGyroscopeChange`、`startGyroscope`、`stopGyroscope` | Android 原生对照通过启停、采样和解绑。迁移规则仍保留拦截。 |
| 相册 | `saveMediaToPhotosAlbum` | 单图可做对照。批量、视频、Live Photo 及逐项回包未覆盖。 |
| 保存与容量 | `saveFile`、`getFileStorageInfo` | `saveFile` 第 2 版继续阻塞。指定路径、移动及持久读回未通过。容量缺等价契约。 |
| AI | `AI.createModel`、`AI.generateText` | 缺等价模型授权与消息契约。 |
| 排行榜 | `submitScore`、`getRankList`、`getMyRank` | 缺等价计分、排名和周期契约。 |
| 评论、赞赏及退出设置 | `interactionOpenApi`、`rewardAuthor`、`setCloseRetentionEnabled` | 评论提交、赞赏和退出挽留仍无可启用的等价映射。 |

`statFile` 的已启用范围是受控路径、类型和大小，`lastModified` 仍未迁移。`share` 只支持配置过的卡片，图片分享在运行时阻止。`postNote` 只打开预填图文草稿。以上三项按范围验收。

## 历史候选记录

公开 MVP 仍读取原 CDN 摘要，13 项预览、28 项阻塞。CLI 将该包中的 4 项云存储识别为可生成的托管数据库服务组合，另有 24 项按原规则阻塞。候选包独立保存，包含 18 项预览、23 项阻塞。候选包用于本地指定摘要的验收。原正式 CDN 文件及签名通道沿用当前配置。

此前的文件与分享复核使用生产 DevKit MCP 0.4.5。2026-12-11 的生产目录读回为 314 项 Bridge 和 44 项 OpenAPI。此前精确查询确认 `share`、`openPost`、`FileSystemManager.readdir`、`FileSystemManager.stat` 的契约仍为 `partial`。四项陀螺仪、`getFileStorageInfo` 和 `saveMediaToPhotosAlbum` 未出现在当前生产 Bridge 目录。[生产发现目录](https://openapi.qiandao.com/devkit/external-config.json)

## 逐项原因与处理

| API | 阻塞原因和本次处理 |
| --- | --- |
| `mkdir` | R11 已验证普通建目录。同路径读回通过才算成功。本地候选开放工具隔离根内非递归创建。 |
| `writeFile` | Android 已验证小文本读回，但覆盖失败时旧内容的状态缺少保证。本地候选只创建新 UTF-8 文件，写后逐字节核对。 |
| `appendFile` | R10 已读回追加结果。候选要求原文件存在，使用原生追加，核对原文、尾部和总字节数。 |
| `readFile` | 已有小文本读回，原生范围曾返回全文，Base64 回包未过。候选限 1024 字节 UTF-8 全文。 |
| `unlink` | R10 已验证单文件删除和对照文件保留。候选限定工具隔离目录的普通文件，并确认删除后路径不存在。 |
| `readDir` | 候选是 `readdir`。缺源端 `truncated` 及大目录完整性证据。 |
| `statFile` | 候选是 `stat`。类型和大小已有证据，`lastModified` 对应字段及精度待确认。 |
| `getFileStorageInfo` | 只能验证某个目录的用量。宿主总配额、临时空间和分片上限缺证据。 |
| `saveFile` | R11 指定目标没有读回，移动和持久化语义未通过。第 2 版保持阻塞。 |
| `startGyroscope` | 缺已冻结的宿主启动、采样间隔和错误回包契约。 |
| `stopGyroscope` | 缺停机后无事件、重复停止及页面离开场景证据。 |
| `onGyroscopeChange` | 缺监听回包、轴数据和跨机型采样证据。 |
| `offGyroscopeChange` | 缺按监听器解绑和重复注册清理的宿主契约。 |
| `AI.createModel` | 缺目标模型选择、鉴权、审核、限额及租户隔离方案。 |
| `AI.generateText` | 缺目标后端以及结构化回包、超时、审核和用量边界。 |
| `addCloudStorage` | 已生成 MongoDB 新增适配，保留服务端 ID 和顺序对齐的逐项状态。本机数据库联调通过，真机待验证。 |
| `updateCloudStorage` | 已生成整段内容替换适配，覆盖逐项状态和读回。本机数据库联调通过，真机待验证。 |
| `queryCloudStorage` | 已生成按 ID 点查和列表分页适配，游标绑定账号和应用。本机数据库联调通过，真机待验证。 |
| `removeCloudStorage` | 已生成作用域内幂等删除适配，重复删除及删除后更新均已在本机数据库验收。真机待验证。 |
| `submitScore` | 缺产品确认及已授权的排行榜服务、提交幂等和身份规则。 |
| `getRankList` | 缺排行、并列与分页的权威结果。 |
| `getMyRank` | 缺账号身份映射与未上榜语义。 |
| `postNote` | 目标有千岛原生发帖候选。还需测试岛屿、图文变体、权限及取消状态。 |
| `share` | 卡片和图片分享分别依赖合法路由、本地或 CDN 图片，以及准确的完成或取消回包。 |
| `interactionOpenApi` | 源端弹出评论编辑器，目标 OpenAPI 直接写入。需要支持预填和用户确认的编辑入口。 |
| `saveMediaToPhotosAlbum` | 缺批量混合媒体、逐项结果和 Live Photo 的完整宿主契约。单图走现有受限图片保存能力。 |
| `rewardAuthor` | 目标赞赏入口及产品许可待确认。 |
| `setCloseRetentionEnabled` | 关闭挽留缺目标等价入口及产品许可。 |

## 本地候选和真机用例

候选从规则仓 `feat/h5-to-miniapp` 工作树构建。选择本地包时需要 `--rules <候选 JSON>` 与 `--candidate-sha256 <候选原始 SHA-256>`。生成要求明确传入 `--preview-partial`。已公开的固定摘要读包路径保留现有行为。

`fixtures/file-note/` 是候选验收项目。小红书入参的文件路径由候选 `getLaunchOptions` 投影出的虚拟根构造，真实文件位于千岛 SDK 分配的应用私有根下独立子目录。全程限制为小型 UTF-8 文本。

1. 输入「散步」，点击创建文件并写入，应显示 6 字节。
2. 把输入改为「🌿」，点击追加，应显示 4 字节。点击读回，应看到「散步🌿」与 10 字节。
3. 点击删除，再尝试读回，页面应报失败且不能回显已删除内容。旧草稿和其它文件不受影响。

源码识别、候选生成和宿主替身测试均有独立结果。未确认宿主实际调用及用户效果前，候选真机状态记录为未验证。
