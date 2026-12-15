// 小程序宿主可能没有 Buffer 或 btoa。先把 JSON 转成 UTF-8 字节串。
function encodeArray(items) {
  const bytes = encodeURIComponent(JSON.stringify(items))
    .replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const chunk = (bytes.charCodeAt(i) << 16)
      | ((bytes.charCodeAt(i + 1) || 0) << 8)
      | (bytes.charCodeAt(i + 2) || 0);
    output += alphabet[(chunk >> 18) & 63] + alphabet[(chunk >> 12) & 63];
    output += i + 1 < bytes.length ? alphabet[(chunk >> 6) & 63] : '=';
    output += i + 2 < bytes.length ? alphabet[chunk & 63] : '=';
  }
  return output;
}

function currentAppId(qd) {
  try {
    const id = qd?.getAccountInfoSync?.()?.miniProgram?.appId;
    return typeof id === 'string' ? id.trim() : '';
  } catch {
    return '';
  }
}

function validateImage(image) {
  const { mimeType, fileType, value } = image ?? {};
  if (!/^image(?:\/.+)?$/.test(mimeType) || !['url', 'file'].includes(fileType)
    || typeof value !== 'string' || !value.trim()) {
    throw new Error('请提供网络图片或本地临时图片');
  }
}

// 小程序宿主不一定提供 URL / URLSearchParams。只校验入口格式，不改写原链接或二次编码 query。
function isMiniAppLink(link) {
  const match = /^https:\/\/(?:dev-)?qiandao\.com(\/[^?]*)\?(.+)$/i.exec(link);
  if (!match || match[1] !== '/miniapp' || /[\\@\s#]/.test(link) || match[2].includes('//')) return false;

  const params = new Map();
  try {
    for (const pair of match[2].split('&')) {
      if (!pair) continue;
      const split = pair.indexOf('=');
      const key = decodeURIComponent(split < 0 ? pair : pair.slice(0, split));
      if (params.has(key)) return false;
      params.set(key, split < 0 ? '' : decodeURIComponent(pair.slice(split + 1)));
    }
  } catch {
    return false;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(params.get('appId') || '')) return false;
  return !params.has('path') || /^\/?[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(params.get('path'));
}

function validateAnchor({ showType, text, link = '', relatedType, relatedId, image, position }) {
  if (!['imageLabel', 'button'].includes(showType)) throw new Error('showType 只能为 imageLabel 或 button');
  if (typeof text !== 'string' || Array.from(text).length > 15) throw new Error('标签文案最多 15 个字');
  if (typeof link !== 'string') throw new Error('标签 link 必须是字符串');
  const target = link.trim();
  if (showType === 'button' && !target) throw new Error('按钮标签（button）必须填写小程序链接');
  if (target && !isMiniAppLink(target)) {
    const hint = showType === 'imageLabel' ? '。仅关联商品时请省略 link，保留 relatedType 和 relatedId' : '';
    throw new Error(showType + ' 的 link 必须是千岛小程序链接（/miniapp?appId=...）' + hint);
  }
  if (image !== undefined) {
    if (showType === 'imageLabel') throw new Error('呼吸点标签（imageLabel）不支持配图，请省略 image 字段');
    validateImage(image);
  }
  if (relatedType !== undefined || relatedId !== undefined) {
    if (relatedType !== 'SPU' || typeof relatedId !== 'string' || !/^[1-9]\d*$/.test(relatedId)) {
      throw new Error('关联商品时请填写 relatedType 为 SPU，relatedId 为正整数字符串');
    }
  }
  if (position === undefined) return;
  const { x, y } = position?.centerPointRatio ?? {};
  const { width, height } = position?.sizeRatio ?? {};
  if (![x, y, width, height].every(Number.isFinite)
    || width <= 0 || width > 1 || height <= 0 || height > 1
    || x < width / 2 || x > 1 - width / 2
    || y < height / 2 || y > 1 - height / 2) {
    throw new Error('标签尺寸或中心点超出图片范围');
  }
}

// 入参使用原始数组和对象，返回值可直接展开到 qd.openPost。
export function buildOpenPostParams(qd, { islandId, title, content, files = [], labels = [], bizData }) {
  const params = {};
  const appId = currentAppId(qd);
  if (appId) params.appId = appId;
  if (islandId != null && (typeof islandId !== 'string' || !/^\d*$/.test(islandId.trim()))) {
    throw new Error('岛屿 ID 应为数字字符串');
  }
  if (islandId?.trim()) params.islandId = islandId.trim();
  if (title) params.title = title;
  if (content) params.content = content;
  if (!Array.isArray(files) || !Array.isArray(labels)) throw new Error('请传入未编码的 files 和 labels 数组');
  for (const file of files) {
    validateImage(file);
    const { anchor = [] } = file;
    if (!Array.isArray(anchor) || anchor.length > 6) throw new Error('每张图最多 6 个标签');
    anchor.forEach(validateAnchor);
  }
  for (const { id, type } of labels) {
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) throw new Error('标签 ID 应为正整数字符串');
    if (typeof type !== 'string' || !['spu', 'tag', 'poi', 'groupon', 'hotspot'].includes(type.toLowerCase())) {
      throw new Error('不支持的帖子关联类型');
    }
  }
  if (files.length) params.files = encodeArray(files);
  if (labels.length) params.labels = encodeArray(labels);
  if (bizData) {
    const { ShowTitle, path, query = '' } = bizData;
    if (typeof path !== 'string' || typeof query !== 'string') throw new Error('请提供回跳路径和查询字符串');
    params.bizData = JSON.stringify({
      ShowTitle,
      path: path.replace(/^\/+/, ''),
      query: query.replace(/^\?+/, ''),
    });
  }
  return params;
}

// 仅用于 success 回调。旧容器可能只确认发布页已打开。
export function readOpenPostResult(res) {
  if (res?.result === 'cancel' || res?.errMsg === 'openPost:cancel') return 'cancelled';
  if (res?.result === 'fail' || (res?.errMsg && res.errMsg !== 'openPost:ok')) return 'failed';
  return res?.result === 'success' ? 'submitted' : 'unknown';
}
