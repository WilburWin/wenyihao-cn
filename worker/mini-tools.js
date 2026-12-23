import { desktopCheckout, mobileCheckout } from './web-checkout.js';
import {
  productFor,
  sandboxReady,
  createXpay,
  liveReady,
  isLiveId,
  paidSelection,
  xpayOrders,
  xpayDetail,
  isSandboxId,
} from './mini-xpay.js';
import qrcode from 'qrcode-generator';
import {
  manifestPage,
  maxFiles,
  pageBatch,
  taskContents,
  validRef,
  writeManifest,
} from './file-manifests.js';
import { issueDownloadTask, readDownloadTask } from './download-tasks.js';
import { filePackage, sharePrice } from './tool-packages.js';

const prefix = '/api/tools/mini/',
  day = 86400000;
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
const random = () => crypto.randomUUID().replaceAll('-', '');
const valid = (s) => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
const check = (ok, message = '请求参数无效。', status = 400) => {
  if (!ok) throw Object.assign(Error(message), { status });
};
const json = (data, status = 200) =>
  Response.json({ ...data, now: Date.now() }, { status, headers: { 'Cache-Control': 'private, no-store' } });
const fresh = (row) => row && row.until > Date.now();
async function readBody(request, limit = 48000) {
  check(request.headers.get('Content-Type')?.split(';')[0].trim() === 'application/json');
  let text = '',
    length = 0;
  const decoder = new TextDecoder();
  for await (const chunk of request.body || []) {
    length += chunk.length;
    check(length <= limit, '请求过大，请重新选择文件。', 413);
    text += decoder.decode(chunk, { stream: true });
  }
  let body;
  try {
    body = JSON.parse(text + decoder.decode());
  } catch {}
  check(body && typeof body === 'object' && !Array.isArray(body));
  return body;
}
async function exchange(env, code) {
  check(env.WX_MINI_APP_ID && env.WX_MINI_APP_SECRET, '请先在 Worker 配置微信小程序登录。', 503);
  check(typeof code === 'string' && code.length > 0 && code.length <= 256);
  const query = new URLSearchParams({
    appid: env.WX_MINI_APP_ID,
    secret: env.WX_MINI_APP_SECRET,
    js_code: code,
    grant_type: 'authorization_code',
  });
  // workerd only supports manual/follow. Never forward login credentials to a redirect target.
  let res;
  try {
    res = await fetch('https://api.weixin.qq.com/sns/jscode2session?' + query, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    check(false, '微信登录服务连接失败，请稍后重试。', 502);
  }
  check(res.ok, '微信登录服务响应异常，请稍后重试。', 502);
  const data = await res.json().catch(() => null);
  check(data && typeof data === 'object' && !Array.isArray(data), '微信登录服务返回格式异常。', 502);
  if (data.errcode) {
    const code = Number(data.errcode);
    const suffix = Number.isSafeInteger(code) ? `（微信错误码 ${code}）` : '';
    check(false, '微信登录未通过，请重新登录。' + suffix, 401);
  }
  check(typeof data.openid === 'string' && data.openid, '微信登录未返回用户标识，请重新登录。', 502);
  return {
    owner: await hash(env.WX_MINI_APP_ID + ':' + data.openid),
    openid: data.openid,
    session_key: data.session_key,
  };
}
async function login(env, storage, code) {
  const { owner } = await exchange(env, code),
    token = random() + random(),
    until = Date.now() + 7 * day;
  await storage.put('mini:session:' + (await hash(token)), { owner, until });
  return { token, until };
}
async function desktop(storage, action, body) {
  if (action === 'pair') {
    const code = random(),
      secret = random(),
      until = Date.now() + 120000;
    const qr = qrcode(0, 'M');
    qr.addData('WYH-SYNC:' + code);
    qr.make();
    await storage.put('mini:pair:' + code, { secret: await hash(secret), until });
    return { code, secret, until, image: qr.createDataURL(6, 24) };
  }
  check(valid(body.code) && valid(body.secret));
  const key = 'mini:pair:' + body.code,
    secret = await hash(body.secret);
  return storage.transaction(async (tx) => {
    const row = await tx.get(key);
    check(fresh(row) && row.secret === secret, '二维码已失效，请重新生成。', 410);
    if (!row.payload) return { waiting: true };
    await tx.delete(key);
    return row.payload;
  });
}
async function activeFriend(bridge, session) {
  if (session.codeId) return (await bridge.activeCode(session.codeId))?.until || 0;
  if (
    session.permanent &&
    bridge.env.DOWNLOAD_ACCESS_CODE &&
    session.permanent === (await hash(bridge.env.DOWNLOAD_ACCESS_CODE))
  )
    return session.until;
  return 0;
}
// A task ticket is scoped to a server-built subset. No client supplies a storage key.
async function desktopManifest(bridge, body) {
  const storage = bridge.ctx.storage;
  const grant = await readDownloadTask(storage, body.token);
  check(grant?.ref, '下载任务已失效。', 410);
  if (grant.kind === 'xpay') {
    await paidSelection(storage, grant.owner, grant.order);
  } else if (grant.kind === 'order') {
    const paid = await storage.get('order:' + grant.order);
    check(
      paid &&
        paid.buyer === grant.buyer &&
        ['paid', 'fulfilled'].includes(paid.status) &&
        !paid.refund &&
        paid.paidAt + day > Date.now(),
      '订单已失效。',
      410,
    );
  } else {
    check(grant.kind === 'friend' && (await activeFriend(bridge, grant)), '朋友访问已失效。', 410);
  }
  const { ref } = grant,
    first = body.page;
  check(Number.isInteger(first) && first >= 1 && first <= ref.pages, '页码无效。');
  const last = Math.min(first + 11, ref.pages);
  return {
    first,
    total: ref.count,
    pages: ref.pages,
    parts: await pageBatch(first, last, (page) => manifestPage(storage, ref, page)),
  };
}

// A share's snapshot is immutable. Reuse already listed pages when quoting and ordering.
async function inventoryPage(bridge, row, page) {
  const key = 'mini:inventory:' + row.snapshot + ':' + page;
  const cached = await bridge.ctx.storage.get(key);
  if (fresh(cached) && cached.path === row.path && cached.total === row.fileCount) return cached;
  const data = await bridge.inventoryPage({
    action: 'bundle-files',
    path: row.path,
    snapshot: row.snapshot,
    page,
  });
  check(
    data.path === row.path &&
      data.total === row.fileCount &&
      Array.isArray(data.files) &&
      data.files.length === Math.min(100, row.fileCount - (page - 1) * 100) &&
      (data.page === undefined || data.page === page),
    '文件清单已变化。',
    409,
  );
  const result = { path: row.path, page, total: row.fileCount, files: data.files };
  if (new TextEncoder().encode(JSON.stringify(result)).length <= 60000)
    await bridge.ctx.storage.put(key, { ...result, until: row.until });
  return result;
}
async function processMini(bridge, request) {
  const url = new URL(request.url),
    action = url.pathname.slice(prefix.length),
    { env } = bridge,
    storage = bridge.ctx.storage;
  check(request.method === 'POST', '请使用 POST。', 405);
  const browser = ['pair', 'poll', 'manifest', 'web-code', 'web-status', 'web-cancel'].includes(action),
    origin = request.headers.get('Origin');
  check(browser ? origin === url.origin : !origin || origin === url.origin, '来源验证失败。', 403);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const bucket =
    action === 'poll' || action === 'web-status' || action === 'manifest'
      ? 'poll'
      : action === 'login' || action === 'pair' || action === 'verify'
        ? 'auth'
        : 'api';
  check(
    await bridge.allow(
      'mini:rate:' + bucket + ':' + (await hash(ip)),
      { poll: 1500, auth: 60, api: 600 }[bucket],
    ),
    '请求较多，请稍后再试。',
    429,
  );
  // A dense JSON list of all 50,000 zero-based indices is 288,891 bytes.
  const body = await readBody(
    request,
    ['quote', 'live-order', 'task', 'sandbox-order'].includes(action) ? 320000 : 48000,
  );
  if (action === 'manifest') return desktopManifest(bridge, body);
  if (action === 'payment-options') return { live: liveReady(env), sandbox: sandboxReady(env) };
  if (browser && action.startsWith('web-')) return desktopCheckout(bridge, request, action, body);
  if (browser) return desktop(storage, action, body);
  if (action === 'login') return login(env, storage, body.code);
  const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') || '')?.[1];
  const sessionKey = 'mini:session:' + (await hash(token || '')),
    session = token && (await storage.get(sessionKey));
  check(fresh(session), '请重新登录微信。', 401);
  const friendId = session.codeId || session.permanent;
  const base = 'mini:user:' + session.owner + ':',
    pay = bridge.payments();
  if (action === 'web-review' || action === 'web-order') {
    return mobileCheckout(bridge, session.owner, action, body, async () => {
      const identity = await exchange(env, body.loginCode);
      const latest = await storage.get(sessionKey);
      check(
        fresh(latest) && identity.owner === session.owner && latest.owner === session.owner,
        '请使用原微信账号重新登录。',
        401,
      );
      check(!(await activeFriend(bridge, latest)), '已启用朋友模式，请在电脑使用朋友码，无需付款。', 409);
      return identity;
    });
  }
  if (action === 'logout') {
    await storage.delete(sessionKey);
    return {};
  }
  if (['verify', 'friend', 'exit'].includes(action)) {
    if (action !== 'friend') {
      delete session.codeId;
      delete session.permanent;
      delete session.suffix;
      if (action === 'verify') {
        const code = body.code;
        check(typeof code === 'string' && code.length > 0 && code.length <= 256);
        if (env.DOWNLOAD_ACCESS_CODE && (await hash(code)) === (await hash(env.DOWNLOAD_ACCESS_CODE)))
          session.permanent = await hash(code);
        else session.codeId = await hash(code.toUpperCase());
        check(await activeFriend(bridge, session), '访问码无效、已撤销或已到期。', 403);
        session.suffix = code.length >= 8 ? code.slice(-4) : '';
      }
      await storage.put(sessionKey, session);
    }
    const expiresAt = await activeFriend(bridge, session);
    return { active: !!expiresAt, expiresAt, suffix: expiresAt ? session.suffix : '' };
  }
  // Only these explicit operations use existing handlers. Never pass client cookies or headers through.
  async function internal(name, data) {
    const buyer = await storage.get(base + 'buyer');
    const headers = { 'Content-Type': 'application/json', Origin: url.origin, 'CF-Connecting-IP': ip };
    if (fresh(buyer)) headers.Cookie = buyer.cookie;
    const r = await bridge.fetch(
      new Request(url.origin + '/api/tools/' + name, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      }),
    );
    const result = await r.json();
    check(r.ok, result.message || '服务暂不可用。', r.status === 401 ? 403 : r.status);
    const cookie = r.headers.get('Set-Cookie')?.split(';')[0];
    if (cookie) await storage.put(base + 'buyer', { cookie, until: Date.now() + 7 * day });
    return result;
  }
  if (action === 'feedback') return internal('feedback/submit', body);
  if (action === 'recover') return internal('payments/recover', { id: body.id });
  if (action === 'orders') {
    const tests = sandboxReady(env) ? await xpayOrders(storage, session.owner, false) : [];
    const live = await xpayOrders(storage, session.owner, true);
    const { orders } = fresh(await storage.get(base + 'buyer'))
      ? await internal('payments/session', { restore: true })
      : { orders: [] };
    return { orders: [...live, ...tests, ...orders].sort((a, b) => b.createdAt - a.createdAt) };
  }
  if (action === 'detail' && (isSandboxId(body.id) || isLiveId(body.id)))
    return xpayDetail(bridge, session.owner, body.id);
  if (action === 'detail') return { order: (await internal('payments/status', { id: body.id })).order };
  if (action === 'import') {
    check(await bridge.allow('mini:import:' + session.owner, 30), '解析次数较多，请稍后再试。', 429);
    const friendUntil = await activeFriend(bridge, session);
    check(
      typeof body.link === 'string' && /^https:\/\/pan\.baidu\.com\/s\/1[\w-]{4,100}$/.test(body.link),
      '请使用百度网盘 /s/ 分享链接或 share/init 链接。',
    );
    check(
      typeof body.code === 'string' && /^(?:[A-Za-z0-9]{4})?$/.test(body.code),
      '提取码应为四位字母或数字。',
    );
    let path;
    const preview = !friendUntil && (liveReady(env) || sandboxReady(env));
    if (friendUntil || preview) {
      check(await bridge.allow('global', 2000), '今日服务额度已用完。', 429);
      ({ path } = await bridge.agent({ action: 'import', link: body.link, code: body.code }));
    } else {
      check(pay.cfg.enabled, '新订单暂未开放，请使用朋友码或恢复已购订单。', 403);
      await internal('payments/session', {});
      ({ path } = await internal('downloads/import', { link: body.link, code: body.code }));
    }
    check(/^\/链接导入\/share-[a-f0-9]{12}$/.test(path), '分享目录无效。', 502);
    const info = await bridge.agent({ action: 'inventory', path });
    check(
      info.path === path &&
        Number.isInteger(info.fileCount) &&
        info.fileCount > 0 &&
        info.fileCount <= 50000 &&
        /^[a-f0-9]{64}$/.test(info.snapshot),
      '文件清单暂不可用。',
      502,
    );
    const id = random(),
      createdAt = Date.now(),
      title = info.firstPath?.slice(path.length + 1).split('/')[0] || info.name;
    const row = {
      id,
      title,
      createdAt,
      path,
      preview,
      friendId: friendUntil ? friendId : null,
      snapshot: info.snapshot,
      fileCount: info.fileCount,
      until: Math.min(createdAt + day, friendUntil || Infinity),
    };
    await storage.put(base + 'share:' + id, row);
    return { shareId: id, title, fileCount: info.fileCount, createdAt };
  }
  if (action === 'recent' || action === 'tasks') {
    const tasks = action === 'tasks',
      rows = await storage.list({ prefix: base + (tasks ? 'task:' : 'share:') });
    const canUseFriend = await activeFriend(bridge, session);
    const orders =
      tasks &&
      Array.from(rows.values()).some((row) => row.orderId && !isLiveId(row.orderId)) &&
      fresh(await storage.get(base + 'buyer'))
        ? (await internal('payments/session', { restore: true })).orders
        : [];
    if (tasks && Array.from(rows.values()).some((r) => isLiveId(r.orderId)))
      orders.push(...(await xpayOrders(storage, session.owner, true)));
    const list = Array.from(rows.values())
      .filter(
        (row) =>
          fresh(row) &&
          (!row.friendId || (canUseFriend && row.friendId === friendId)) &&
          (!tasks ||
            (row.orderId
              ? orders.some(
                  (o) =>
                    o.id === row.orderId &&
                    !o.refundPending &&
                    o.retryUntil > Date.now() &&
                    ['paid', 'fulfilled'].includes(o.status),
                )
              : canUseFriend)),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, tasks ? 10 : 5);
    if (tasks) {
      for (const task of list) {
        if (task.ref) {
          const first = await manifestPage(storage, task.ref, 1);
          task.files = first.slice(0, 10).map(({ path, name, size }) => ({ id: path, name, size }));
        }
      }
    }
    return {
      list: list.map(({ id, title, createdAt, fileCount, files, size, orderId, until }) => ({
        id,
        title,
        createdAt,
        fileCount,
        ...(tasks
          ? { shareTitle: title, orderNo: orderId, files, size, expiresAt: until, status: 'ready' }
          : {}),
      })),
    };
  }
  let source = body;
  if (action === 'regenerate' || action === 'sync') {
    check(valid(body.id));
    source = await storage.get(base + 'task:' + body.id);
    check(fresh(source), '任务已过期，请重新选文件。', 410);
  }
  check(
    ['files', 'quote', 'live-order', 'sandbox-order', 'task', 'regenerate', 'sync'].includes(action),
    '未知操作。',
    404,
  );
  const { shareId, orderId } = source;
  if (action === 'live-order') {
    check(liveReady(env), '当前未开放正式支付。', 503);
    check(!orderId && body.env === 0 && valid(shareId), '正式订单参数错误。');
    check(await bridge.allow('xpay:live:create:' + session.owner, 20), '下单频繁，请稍后再试。', 429);
  }
  if (action === 'sandbox-order') {
    check(sandboxReady(env), '微信虚拟支付沙箱未配置。', 503);
    check(!orderId && body.env === 1 && valid(shareId), '仅支持沙箱环境。');
    check(await bridge.allow('xpay:test:create:' + session.owner, 20), '沙箱下单频繁，请稍后再试。', 429);
  }
  if (['task', 'regenerate', 'quote', 'live-order', 'sandbox-order'].includes(action))
    check(await bridge.allow('mini:build:' + session.owner, 80), '请稍后再生成任务。', 429);
  let row,
    root,
    order,
    friendUntil = 0;
  if (isLiveId(orderId)) {
    if (action === 'sync') await xpayDetail(bridge, session.owner, orderId);
    order = await paidSelection(storage, session.owner, orderId);
    root = order.path;
  } else if (orderId) {
    const result = await internal('payments/session', { restore: true });
    order = result.orders.find((o) => o.id === orderId);
    check(
      order &&
        ['paid', 'fulfilled'].includes(order.status) &&
        !order.refundPending &&
        order.retryUntil > Date.now(),
      '订单未授权或已失效。',
      403,
    );
    root = order.path;
  } else {
    check(valid(shareId));
    row = await storage.get(base + 'share:' + shareId);
    check(fresh(row), '解析记录已过期，请重新解析。', 410);
    root = row.path;
    friendUntil = await activeFriend(bridge, session);
    check(
      (!row.friendId || (friendUntil && row.friendId === friendId)) &&
        (!source.friendId || source.friendId === friendId),
      '请使用原朋友访问码。',
      403,
    );
    check(
      friendUntil ||
        (row.preview && (liveReady(env) || sandboxReady(env))) ||
        (pay.cfg.enabled &&
          (await pay.allowed(
            new Request(url, { headers: { Cookie: (await storage.get(base + 'buyer'))?.cookie || '' } }),
            root,
          ))),
      '请先验证朋友码或重新解析。',
      403,
    );
  }
  // Regeneration reuses the exact same captured subset; it cannot extend the paid window.
  if (action === 'regenerate') {
    check(validRef(source.ref, source.fileCount) && (order || friendUntil), '任务已失效。', 410);
    const until = Math.min(source.until, order?.retryUntil || friendUntil);
    await manifestPage(storage, source.ref, 1);
    await storage.put(base + 'task:' + source.id, { ...source, createdAt: Date.now(), until });
    return { id: source.id, expiresAt: until };
  }
  const pageOf = async (page) =>
    isLiveId(orderId)
      ? { path: root, total: order.fileCount, page, files: await manifestPage(storage, order.ref, page) }
      : order
        ? internal('payments/files', { id: orderId, page })
        : inventoryPage(bridge, row, page);
  const total = order ? order.fileCount || 1 : row.fileCount;
  const fixedPages = !order?.ref && order?.kind !== 'selection';
  const pageCount = order?.ref?.pages || (fixedPages ? Math.ceil(total / 100) : maxFiles);
  if (action === 'files') {
    const page = body.page;
    check(Number.isInteger(page) && page >= 1 && page <= pageCount, '页码无效。');
    const last = body.batch === true && (!order || order.ref) ? Math.min(page + 7, pageCount) : page;
    const parts = await pageBatch(page, last, pageOf);
    check(
      parts.every((data) => data.path === root && data.total === total && data.files?.length),
      '文件清单已变化。',
      409,
    );
    return {
      path: root,
      page,
      total,
      nextPage: last + 1,
      files: parts.flatMap((part) => part.files),
      root: order?.kind === 'file' ? root.slice(0, root.lastIndexOf('/')) : root,
      authorized: !!(order || friendUntil),
      live: !order && !friendUntil && liveReady(env),
      sandbox: !order && !friendUntil && sandboxReady(env),
    };
  }
  if (action === 'sync') {
    check(valid(body.code));
    const key = 'mini:pair:' + body.code;
    check(source.orderId || friendUntil, '朋友访问已失效。', 403);
    const pair = await storage.get(key);
    check(fresh(pair) && !pair.payload, '二维码已使用或过期。', 410);
    check(validRef(source.ref, source.fileCount), '请重新生成下载任务。', 410);
    const ref = source.ref,
      until = Math.min(source.until, order?.retryUntil || friendUntil);

    await storage.transaction(async (tx) => {
      const latest = await tx.get(key);
      check(fresh(latest) && !latest.payload, '二维码已使用或过期。', 410);
      const current = await tx.get(sessionKey);
      check(fresh(current) && current.owner === session.owner, '请重新登录微信。', 401);
      check(until > Date.now(), '任务已过期，请重新选文件。', 410);
      let grant;
      if (isLiveId(orderId)) {
        const paid = await paidSelection(tx, current.owner, orderId);
        // Subsets are created only by reading paid pages, never client paths.
        check(
          paid.retryUntil >= until && (ref.id === paid.ref.id || source.parent === paid.ref.id),
          '不在已购范围内。',
          403,
        );
        grant = { kind: 'xpay', owner: current.owner, order: orderId, ref };
      } else if (order) {
        const paid = await tx.get('order:' + order.id);
        check(
          paid && ['paid', 'fulfilled'].includes(paid.status) && !paid.refund && paid.paidAt + day >= until,
          '订单当前不可下载。',
          403,
        );
        grant = { kind: 'order', order: order.id, buyer: paid.buyer, ref };
      } else {
        check(
          source.friendId && source.friendId === (current.codeId || current.permanent),
          '请使用原朋友访问码。',
          403,
        );
        if (current.codeId)
          check((await tx.get('friend-code:' + current.codeId))?.until >= until, '朋友访问已失效。', 403);
        else check(await activeFriend(bridge, current), '朋友访问已失效。', 403);
        grant = {
          kind: 'friend',
          root,
          ref,
          codeId: current.codeId || null,
          permanent: current.permanent || null,
        };
      }
      const ticket = await issueDownloadTask(tx, grant, until);
      const task = {
        ...ticket,
        path: root,
        kind: order?.kind || 'share',
        endpoint: order && !isLiveId(orderId) ? '/api/tools/payments/file' : '/api/tools/downloads/file',
      };
      await tx.put(key, { ...latest, payload: { task, ...(await taskContents(tx, ref)) } });
    });
    return { taskCount: 1 };
  }
  const ids = source.fileIds;
  check(
    Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= maxFiles &&
      ids.every((n) => Number.isSafeInteger(n) && n >= 0) &&
      new Set(ids).size === ids.length,
    '每次请选择 1–50,000 个文件。',
  );
  const wanted = new Set(ids),
    files = [];
  let offset = 0,
    size = 0;
  check(
    ids.every((id) => id < total),
    '文件序号超出范围。',
  );
  // Snapshot inventories always use fixed 100-file pages. Purchased selection chunks may be shorter.
  const pages = fixedPages
    ? [...new Set(ids.map((i) => Math.floor(i / 100) + 1))].sort((a, b) => a - b)
    : Array.from({ length: pageCount }, (_, i) => i + 1);
  const batchSize = order && !order.ref ? 1 : 12;
  outer: for (let i = 0; i < pages.length; i += batchSize) {
    const batch = pages.slice(i, i + batchSize);
    const results = await Promise.all(batch.map(pageOf));
    for (const [index, data] of results.entries()) {
      if (fixedPages) offset = (batch[index] - 1) * 100;
      check(data.path === root && data.total === total && data.files?.length, '文件清单已变化。', 409);
      for (const f of data.files) {
        if (wanted.has(offset++)) {
          check(
            Number.isSafeInteger(f.size) &&
              f.size >= 0 &&
              typeof f.name === 'string' &&
              (order?.kind === 'file' ? f.path === root : f.path.startsWith(root + '/')),
          );
          files.push({ path: f.path, name: f.name, size: f.size });
          size += f.size;
        }
      }
      if (offset >= data.total || files.length === ids.length) break outer;
    }
  }
  check(ids.length === files.length && Number.isSafeInteger(size), '请重新选择文件。');
  if (action === 'quote' || action === 'sandbox-order' || action === 'live-order') {
    const quote = {
      amountCents: files.length === 1 ? filePackage.priceCents : sharePrice(size),
      fileCount: files.length,
      size,
    };
    if (action === 'quote')
      return {
        ...quote,
        catalogProductId: productFor(quote.amountCents, 0),
        sandboxProductId: productFor(quote.amountCents, 1),
        live: !order && !friendUntil && liveReady(env),
        sandbox: !order && !friendUntil && sandboxReady(env),
      };
    check(!friendUntil && !row.friendId, '已授权的文件无需购买。', 409);
    check(body.expectedCents === quote.amountCents, '价格已变化，请重新核价。', 409);
    const identity = await exchange(env, body.loginCode);
    const latest = await storage.get(sessionKey);
    check(
      fresh(latest) && identity.owner === session.owner && latest.owner === session.owner,
      '请使用原微信账号重新登录。',
      401,
    );
    check(fresh(row) && !(await activeFriend(bridge, latest)), '请重新核对文件及访问权限。', 409);
    if (action === 'live-order') {
      check(
        new Set(files.map((f) => f.path)).size === files.length &&
          files.every((f) => pay.safePath(f.path) === f.path),
        '文件路径无效。',
        409,
      );
      // Check the snapshot and agent before offering a real charge. Never retain the temporary URL.
      const probe = await bridge.agent({
        action: 'bundle-link',
        path: root,
        snapshot: row.snapshot,
        filePath: files[0].path,
      });
      pay.safeDownload(probe.url);
      return createXpay(bridge, session.owner, identity, quote, {
        path: root,
        snapshot: row.snapshot,
        files,
        name: files.length === 1 ? files[0].name : row.title || '已选文件',
      });
    }
    return createXpay(bridge, session.owner, identity, quote);
  }
  check(
    order || (friendUntil && (await activeFriend(bridge, session))),
    '请先验证朋友码或恢复已购订单。',
    403,
  );
  const createdAt = Date.now(),
    until = order?.retryUntil || Math.min(createdAt + 3600000, friendUntil, row.until);
  const id = random();
  check(until > createdAt, '任务已过期，请重新选择。', 410);
  const ref = order?.ref && files.length === total ? order.ref : await writeManifest(storage, files, until);
  const record = {
    id,
    createdAt,
    until,
    friendId: order ? null : friendId,
    title: order?.name || row?.title,
    orderId: orderId || '',
    shareId: shareId || '',
    ref,
    ...(order?.ref ? { parent: order.ref.id } : {}),
    size,
    fileCount: files.length,
  };
  await storage.put(base + 'task:' + id, record);
  return { id, expiresAt: until };
}
export async function miniRequest(bridge, request) {
  try {
    return json(await processMini(bridge, request));
  } catch (error) {
    const failure = bridge.importFailure(error);
    if (failure) {
      const { status, ...body } = failure;
      return json(body, status);
    }
    return error.status >= 400 && error.status < 600
      ? json({ message: error.message }, error.status)
      : json({ message: '暂时无法完成请求，请检查分享、提取码和服务连接。' }, 502);
  }
}
