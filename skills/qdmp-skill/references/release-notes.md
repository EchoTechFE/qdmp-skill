# QDMP Skill v1.1.28

## 用户可见更新

- 修正了 `qd.openPost` 的双标签示例和链接校验。呼吸点（`imageLabel`）仅关联商品时，传 `relatedType: 'SPU'` 和正整数字符串 `relatedId`，省略 `link` 和 `image`。
- 按钮（`button`）必须填写千岛小程序链接。两种标签的非空 `link` 都会在打开发布器前检查，提前拦截会导致 `41001 daoLink 不合法` 的 `/spu` 商品详情链接。

## 升级方式

按原渠道更新 Skill，重新加载宿主或开启新会话。已复制旧版 `open-post.mjs` 的项目需同步更新项目内的校验代码，并移除商品呼吸点中指向 `/spu` 的 `link`，保留商品关联字段。请在目标客户端验证呼吸点的点击行为。
