# 小红书云存储转换

用户在小工具中备份私有记录后，可以用同一千岛账号在另一台设备恢复。CLI 在 `scan` 阶段匹配 API 和场景，在 `apply` 阶段生成 EMP 适配、Hono 开发 Runtime、Go 正式后端路由和验收报告。两种后端各自使用对应环境的托管 MongoDB。现有 CDN 规则继续负责源方法、规则修订和原始摘要核验。[小红书云存储契约](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-15)

| 源 API | 应用后端路由 | 转换语义 |
| --- | --- | --- |
| `addCloudStorage` | `POST /xhs-cloud/v1/insert` | 逐项新增 JSON 对象。服务端生成 24 位十六进制 ID，回包与输入顺序对应。 |
| `updateCloudStorage` | `POST /xhs-cloud/v1/replace` | 更新私有集合内指定 ID 对应的整段 `content`，移除未提交的旧字段，记录不存在时这一项失败。 |
| `queryCloudStorage` | `POST /xhs-cloud/v1/query` | 指定集合与 ID 时点查，列表支持分类及跨分类分页。默认 20 条，列表游标绑定账号、AppID、分类和页大小。末页省略游标。 |
| `removeCloudStorage` | `POST /xhs-cloud/v1/delete` | 仅删除当前账号在本 App 的记录。重复删除已缺失记录幂等成功，更新不会重新创建已删除项。 |

新增和更新的批次上限为 100 条，每条 JSON 内容最多 65,536 字节。更新、点查和删除拒绝批内重复 ID。写回区分 `SUCCESS`、`FAILED` 和 `UNKNOWN`。超时或回包不完整时先查询核对，不自动重发写请求。分页按创建时间和 ID 排序。Hono 开发 Runtime 使用有界查询后在应用层排序。扫描返回 50 条时报告 `query-scope-limit`，以免返回不完整列表。按 ID 点查独立执行。

## 登录及数据边界

每次云操作从 `qd.login` 取本次授权码，只向当前 App 的千岛业务后端发送授权码和请求数据。后端从[全栈模板配置](../../knowledge/backend-production.md#凭据引导与自动写入)读取原始 AppID 和解析后的 AppSecret，使用 `AUTHORIZATION_CODE` 换票，取成功响应的 `data.openId`。服务端按 `appId + openId + collection` 约束读写。授权码、记录内容、ID 和密钥不进入脱敏日志。新工程只声明托管数据源，连接配置由平台预检和授权流程处理。[千岛登录换票](../../knowledge/development-guide.md#用户登录换票与-openid) · [托管数据库准备](../../knowledge/project-workflows.md#部署预检与确认)

## 先迁移后按目标环境自动准备

缺少 AppID 时，CLI 照常生成四条云存储路由和托管数据源声明，本地用合成数据测试。生成时标明项目来自小红书迁移，开发库自动配置以此标记和托管数据库声明为限。只有进入真机或发布时，才使用或引导用户创建一个 EMP AppID，并通过 `qdmp init -a <AppID>` 绑定。同一个 AppID 在千岛平台分别使用开发、正式实例。用户可以用「先试跑」或「正式上线」描述意图，由 Skill 确定环境。

| 用户要做什么 | 资源目标 | 首次只读检查 |
| --- | --- | --- |
| 本地看迁移结果 | 无需平台实例 | `qdmp build` 和本地用例 |
| 真机验证云备份 | 开发 Runtime 和开发库 | `qdmp deploy prepare --target dev --scope backend --json` |
| 正式上线云备份 | 正式后端和正式库 | `qdmp deploy prepare --target prod --scope backend --json` |

若用户同时要求验收和正式上线，先验证开发环境，再针对同一 AppID 准备正式环境。按环境分别记录申请和部署结果。

- `ready` 表示预检通过。已有连接配置直接复用。
- `NotFound` 表示平台确认目标环境缺实例。在部署确认中一次说明申请和凭据下发的影响。已有授权覆盖相应动作时，对同一个目标执行 `--apply --provision-managed-mongodb`。CLI 重查状态、提交一次申请并只读等待。资源准备命令之后才进入后端部署。
- `Running` 且缺连接配置时，初始化接口可能重置已有密码。相关授权已覆盖时，在同一次准备命令上加 `--initialize-managed-mongodb`。只授权申请时先完成开通。CLI 将连接保存到受保护的项目主配置，开发写 `mongodb.environments.development`，正式写 `mongodb.environments.production`，另一套配置照常保留。
- 实例正在开通时只读复查。权限不足、接口不可用、申请或下发结果未确认时，提示具体阶段并暂停部署。手头的迁移项目和本地验收结果可继续使用。

## 本地与真机验收

从迁移目录运行 `fixtures/acceptance/run.mjs`。设置 `QDMP_XHS_TEST_MONGO_URI` 可启用真实本地数据库测试，值为独立的 `mongodb://127.0.0.1:<port>`。测试创建和清理随机测试库。真实 MongoDB 测试由生成的「散步观察卡」工作流发起，通过本地后端执行。千岛宿主和换票端使用合成替身。加入 `--build` 验收 EMP 编译。结果分别记录于 `automated-coverage.json` 和 `cloud-mongodb-test.log`。

获授权后，依次核对目标 App 的数据库就绪、凭据配置和已部署验收后端。扫码测试使用两个设备和两个千岛账号，数据仅使用合成观察笔记。

1. 设备 A 用账号甲新建一条观察，在设备 B 用同账号恢复，核对标题和正文。
2. 设备 B 修改观察，用设备 A 恢复并核对新值。用本地回归核对整段替换和部分失败。
3. 另一账号尝试恢复，原记录不可见。切回账号甲核对记录仍在。
4. 从设备 B 删除，在设备 A 恢复应显示无云备份。真机日志记录四项 API 的登录阶段、HTTP 结果、回包数量和逐项状态计数，并结合页面实际结果填写覆盖报告。

真机无网络、登录取消、未授权及应用后端未就绪按实际阶段记录。后端地址匹配失败时应在登录前停止，授权码只能发给当前 App 的生产域名或已验证的开发 Runtime 绑定。若后端缺路由、数据库未就绪或回包不确定，界面应提示原因。只有查询成功且 `items: []` 才可显示没有云备份。

「散步观察卡」重新生成后的开发 Runtime 已通过四项 CRUD 真机用例，另有操作者确认同账号跨设备恢复和异账号隔离。每个新目标 App 仍需确认数据库实例、四条路由和客户端登录权限；正式 Go 后端和开发 Hono 绑定各自验收。开发版列表达到当前有界扫描上限时，需要按集合缩小范围，生产分页单独验证。

迁移交付的是同语义的云存储代码和服务。小红书已有用户数据的导出、账号对应和导入需要独立方案及授权；CLI 不自动搬动历史数据。
