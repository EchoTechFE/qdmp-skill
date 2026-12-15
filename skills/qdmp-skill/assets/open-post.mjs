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

// 小程序宿主不一定提供 URL / URLSearchParams。只在校验时解码，原链接随 files 原样传入。
const redirectKey = /^(redirect|url|next|return|returnurl|return_url|callback|target|goto|jump|open|dest|destination|href|continue|to)$/i;
function parseParams(query, nested = false) {
  const params = new Map();
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const split = pair.indexOf('=');
    const key = decodeURIComponent(split < 0 ? pair : pair.slice(0, split));
    const value = split < 0 ? '' : decodeURIComponent(pair.slice(split + 1));
    if ((!nested && params.has(key)) || redirectKey.test(key.trim())) return null;
    if (/[\\@]|\/\/|(?:javascript|data|vbscript):/i.test(key + '=' + value)) return null;
    params.set(key, value);
  }
  return params;
}

// showType 只控制外观。链接按关联对象分流，长 ID 全程按字符串比较。
function matchesAnchorLink(link, spuId) {
  if (typeof link !== 'string' || /[\\@\s#]/.test(link)) return false;
  const match = /^https:\/\/(?:dev-)?qiandao\.com(\/[^?]*)\?(.+)$/i.exec(link);
  if (!match || match[1].includes('//')) return false;
  try {
    const [, path, query] = match;
    const params = parseParams(query);
    if (!params) return false;
    if (spuId !== undefined) {
      return /^\/spu(?:\/|$)/.test(path) && !decodeURIComponent(path).split('/').includes('..')
        && params.get('id') === spuId;
    }
    if (path !== '/miniapp' || !/^[A-Za-z0-9_-]+$/.test(params.get('appId') || '')) return false;
    if (params.has('path') && !/^\/?[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(params.get('path'))) return false;
    return !params.has('query') || parseParams(params.get('query'), true) !== null;
  } catch {
    return false;
  }
}

function validateAnchor({ showType, text = '', link, relatedType, relatedId, image, position }) {
  if (!['imageLabel', 'button'].includes(showType)) throw new Error('showType 只能为 imageLabel 或 button');
  if (typeof text !== 'string' || Array.from(text).length > 15) throw new Error('标签文案最多 15 个字');
  if (relatedType !== undefined || relatedId !== undefined) {
    if (relatedType !== 'SPU' || typeof relatedId !== 'string' || !/^[1-9]\d*$/.test(relatedId)) {
      throw new Error('关联商品时请填写 relatedType 为 SPU，relatedId 为正整数字符串');
    }
  }
  if (!matchesAnchorLink(link, relatedId)) {
    const expected = relatedType === 'SPU'
      ? '商品链接（/spu?id=...），id 必须与 relatedId 一致'
      : '千岛小程序链接（/miniapp?appId=...）';
    throw new Error(showType + ' 的 link 必须填写' + expected);
  }
  if (image !== undefined) validateImage(image);
  // iOS 会一次解码全部图片，任意标签缺少中心点或链接都会使整组预填失败。
  const { x, y } = position?.centerPointRatio ?? {};
  if (![x, y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) {
    throw new Error('请填写 position.centerPointRatio，x 和 y 必须在 0 到 1 之间');
  }
  if (position.deltaAngle !== undefined && !Number.isFinite(position.deltaAngle)) throw new Error('标签角度无效');
  if (position.sizeRatio === undefined) return;
  const { width, height } = position.sizeRatio ?? {};
  if (![width, height].every(Number.isFinite)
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
  if (res?.result === 'cancel' || res?.event === 'cancel' || res?.errMsg === 'openPost:cancel') return 'cancelled';
  if (res?.result === 'fail' || res?.event === 'fail' || (res?.errMsg && res.errMsg !== 'openPost:ok')) return 'failed';
  const submitted = res?.event === 'submit' && /^[1-9]\d*$/.test(res.post_id);
  return res?.result === 'success' || submitted ? 'submitted' : 'unknown';
}
