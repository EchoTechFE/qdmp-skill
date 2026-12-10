# 小红书振动与屏幕常亮迁移

| Bridge API | 业务参数 | 使用边界 |
| --- | --- | --- |
| `qd.vibrateShort` | `type` 为 `light`、`medium` 或 `heavy` | 按原场景保留强度。机型可能无法按指定强度振动。 |
| `qd.vibrateLong` | 无业务参数 | 保留长振语义。 |
| `qd.setKeepScreenOn` | `keepScreenOn` 为布尔值。传 `true` 开启，传 `false` 释放 | 用于前台持续交互。场景结束时释放。 |

小红书源端振动要求 iOS / Android 9.50+，常亮要求 9.55+。这些版本号只用于源端判断。源端振动无需申请运行时系统权限。千岛端的支持与失败原因以实际宿主为准。迁移保留入参、调用时机和可选能力失败时的业务流程。成功回包按源端约定形成 `errMsg`，振感和亮屏时长由真机另行验收。[小红书振动](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-13) · [小红书常亮](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-20)

千岛业务调用前检查方法是否存在及 `qd.canIUse('方法名')`。缺方法或无法执行时，继续可正常完成的核心动作。诊断页可在用户点击后直调一次，区分方法未暴露、宿主无处理器、权限拒绝和参数问题。分别记录成功、失败或 Promise 终态，`complete` 仅记录调用结束。计时从开启成功后开始，验收还需确认设备正常熄屏档位和实际屏幕状态。

截至 2026-12-11，生产 DevKit MCP 0.4.5 对三项的契约覆盖均为 `partial`，最低基础库版本未给出，Android 等运行平台的支持字段为 `unknown`。vivo V2302A、Android 16、千岛 6.71.0、SDK 1.0.61 的同构建真机对照中，`develop` 与 `trial` 均返回 `canIUse=false` 和 `missing-handler`。记录实际机型、App、SDK 与入口后再判定支持范围。[千岛 Bridge](https://open.qiandao.com/docs/bridge.md) · [DevKit 生产目录](https://openapi.qiandao.com/devkit/external-config.json) · [双入口真机证据](coverage.md#android-设备反馈双入口复测)
