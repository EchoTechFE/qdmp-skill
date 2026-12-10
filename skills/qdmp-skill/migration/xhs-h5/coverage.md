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

共识别 41 项、65 处源调用，未解析调用为 0。13 项进入预览转换，28 项保留阻塞。此处真机状态只登记本次 MVP 结果。

| API | 调用点 | 规则版本 | 生成结果 | 真机状态 |
| --- | ---: | ---: | --- | --- |
| `AI.createModel` | 1 | 1 | 阻塞 | 未调用 |
| `AI.generateText` | 1 | 1 | 阻塞 | 未调用 |
| `addCloudStorage` | 1 | 1 | 阻塞 | 未调用 |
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
| `queryCloudStorage` | 1 | 1 | 阻塞 | 未调用 |
| `readDir` | 1 | 1 | 阻塞 | 未调用 |
| `readFile` | 1 | 1 | 阻塞 | 未调用 |
| `removeCloudStorage` | 1 | 1 | 阻塞 | 未调用 |
| `removeStorage` | 4 | 1 | 预览已生成 | 待验证 |
| `rewardAuthor` | 1 | 1 | 阻塞 | 未调用 |
| `saveFile` | 1 | 2 | 阻塞 | 未调用 |
| `saveImageToPhotosAlbum` | 1 | 1 | 预览已生成 | 待验证 |
| `saveMediaToPhotosAlbum` | 1 | 1 | 阻塞 | 未调用 |
| `setCloseRetentionEnabled` | 1 | 1 | 阻塞 | 未调用 |
| `setKeepScreenOn` | 4 | 1 | 预览已生成 | 待验证 |
| `setStorage` | 5 | 1 | 预览已生成 | 待验证 |
| `share` | 2 | 1 | 阻塞 | 未调用 |
| `startGyroscope` | 1 | 1 | 阻塞 | 未调用 |
| `statFile` | 1 | 1 | 阻塞 | 未调用 |
| `stopGyroscope` | 1 | 1 | 阻塞 | 未调用 |
| `submitScore` | 1 | 1 | 阻塞 | 未调用 |
| `unlink` | 2 | 1 | 阻塞 | 未调用 |
| `updateCloudStorage` | 1 | 1 | 阻塞 | 未调用 |
| `vibrateLong` | 2 | 1 | 预览已生成 | 待验证 |
| `vibrateShort` | 2 | 1 | 预览已生成 | 待验证 |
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
