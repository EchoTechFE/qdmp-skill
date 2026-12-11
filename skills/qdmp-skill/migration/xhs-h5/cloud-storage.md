# 小红书云存储转换

用户在小工具中备份私有记录后，可以用同一千岛账号在另一台设备恢复。CLI 在 `scan` 阶段匹配 API 和场景，在 `apply` 阶段生成 EMP 适配、Hono 开发 Runtime、Go 正式后端路由和验收报告。两种后端各自使用对应环境的托管 MongoDB。现有 CDN 规则继续负责源方法、规则修订和原始摘要核验。[小红书云存储契约](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-16)

| 源 API | 应用后端路由 | 转换语义 |
| --- | --- | --- |
| `addCloudStorage` | `POST /xhs-cloud/v1/insert` | 逐项新增 JSON 对象。服务端生成 24 位十六进制 ID，回包与输入顺序对应。 |
| `updateCloudStorage` | `POST /xhs-cloud/v1/replace` | 更新私有集合内指定 ID 对应的整段 `content`，移除未提交的旧字段，记录不存在时这一项失败。 |
| `queryCloudStorage` | `POST /xhs-cloud/v1/query` | 指定集合与 ID 时点查，列表支持分类及跨分类分页。默认 20 条，列表游标绑定账号、AppID、分类和页大小。末页省略游标。 |
| `removeCloudStorage` | `POST /xhs-cloud/v1/delete` | 仅删除当前账号在本 App 的记录。重复删除已缺失记录幂等成功，更新不会重新创建已删除项。 |

新增和更新的批次上限为 100 条，每条 JSON 内容最多 65,536 字节。更新、点查和删除拒绝批内重复 ID。写回区分 `SUCCESS`、`FAILED` 和 `UNKNOWN`。超时或回包不完整时先查询核对，不自动重发写请求。分页按创建时间和 ID 排序。Hono 开发 Runtime 使用有界查询后在应用层排序。扫描返回 50 条时报告 `query-scope-limit`，以免返回不完整列表。按 ID 点查独立执行。

## 登录及数据边界

每次云操作从 `qd.login` 取本次授权码，只向当前 App 的千岛业务后端发送授权码和请求数据。后端用目标 AppID、运行环境注入的 AppSecret 和 `AUTHORIZATION_CODE` 换票，取成功响应的 `data.openId`。服务端按 `appId + openId + collection` 约束读写。授权码、记录内容、ID 和密钥不进入脱敏日志。新工程只声明托管数据源，连接配置由平台预检和授权流程处理。[千岛登录换票](../../knowledge/development-guide.md#用户登录换票与-openid) · [托管数据库准备](../../knowledge/project-workflows.md#部署预检与确认)

## 本地与真机验收

从迁移目录运行 `fixtures/acceptance/run.mjs`。设置 `QDMP_XHS_TEST_MONGO_URI` 可启用真实本地数据库测试，值为独立的 `mongodb://127.0.0.1:<port>`。测试创建和清理随机测试库。真实 MongoDB 测试由生成的「散步观察卡」工作流发起，通过本地后端执行。千岛宿主和换票端使用合成替身。加入 `--build` 验收 EMP 编译。结果分别记录于 `automated-coverage.json` 和 `cloud-mongodb-test.log`。

获授权后，依次核对目标 App 的数据库就绪、凭据配置和已部署验收后端。扫码测试使用两个设备和两个千岛账号，数据仅使用合成观察笔记。

1. 设备 A 用账号甲新建一条观察，在设备 B 用同账号恢复，核对标题和正文。
2. 设备 B 修改观察，用设备 A 恢复并核对新值。用本地回归核对整段替换和部分失败。
3. 另一账号尝试恢复，原记录不可见。切回账号甲核对记录仍在。
4. 从设备 B 删除，在设备 A 恢复应显示无云备份。真机日志记录四项 API 的登录阶段、HTTP 结果、回包数量和逐项状态计数，并结合页面实际结果填写覆盖报告。

真机无网络、登录取消、未授权及应用后端未就绪按独立状态记录。小红书存量数据导出和两端账号归属需要单独的授权来源。
