# QDMP Skill v1.1.30

## 用户可见更新

- 修正了 `qd.openPost` 的链接校验和双标签示例。每个图上标签都要传非空 `link` 和 `position.centerPointRatio`，避免 iOS 6.73 提示「分享内容暂不可用」。
- 按 `relatedType` 选择链接。关联 SPU 时，商品链接中的 `id` 必须与 `relatedId` 一致。未关联 SPU 时，省略两个关联字段并填写千岛小程序链接。
- 兼容 iOS 返回 `event: 'submit'` 和有效 `post_id` 的提交回调。取消和失败信号仍优先处理。

## 升级方式

按原渠道更新 Skill，重新加载宿主或开启新会话。从 v1.1.28 升级时，请同步更新项目中的 `open-post.mjs` 和发帖草稿。为关联商品的标签补回 `link: 'https://qiandao.com/spu?id=' + spuId`，保留 `relatedType: 'SPU'` 和 `relatedId: spuId`，并检查每个标签的中心坐标。
