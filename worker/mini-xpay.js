import { validRef, writeManifest } from './file-manifests.js';
// Environment is derived from server-generated IDs, never from a client callback.
const day = 86400000,
  retryMs = 300000;
const bytes = (s) => new TextEncoder().encode(s);
const hex = (data) => Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, '0')).join('');
const ensure = (condition, message = '微信查单异常，请稍后刷新。', status = 502) => {
  if (!condition) throw Object.assign(Error(message), { status });
};
export const isSandboxId = (id) => typeof id === 'string' && /^XS[a-f0-9]{30}$/.test(id);
export const isLiveId = (id) => typeof id === 'string' && /^XP[a-f0-9]{30}$/.test(id);
const prefix = (live) => (live ? 'xpay:live:' : 'xpay:test:');
const orderKey = (id) => prefix(isLiveId(id)) + 'order:' + id;
const queueKey = (id) => prefix(isLiveId(id)) + 'queue:' + id;
const userKey = (owner, live) => prefix(live) + 'user:' + owner;
const manifestKey = (id) => 'xpay:live:manifest:' + id;
const active = (row) => row?.status === 'paid' && row.retryUntil > Date.now();
// Existing live goods belong to the merchant. Never derive IDs by rounding the fee.
const catalog = {
  50: ['dj0', 'cmd_050'],
  100: ['dj1', 'cmd_100'],
  200: ['dj2', 'cmd_200'],
  300: ['dj3', 'cmd_300'],
  500: ['dj5', 'cmd_500'],
};
export function productFor(amountCents, env) {
  ensure(
    Number.isSafeInteger(amountCents) && Object.hasOwn(catalog, amountCents) && (env === 0 || env === 1),
    '未配置对应的微信道具。',
    400,
  );
  return catalog[amountCents][env];
}
function configured(env, live) {
  return !!(
    env.WX_MINI_APP_ID === 'wx932feed8ee8a8bb3' &&
    env.WX_MINI_APP_SECRET &&
    env.WX_XPAY_OFFER_ID === '1450779993' &&
    appKey(env, live)
  );
}
const appKey = (env, live) => (live ? env.WX_XPAY_LIVE_APP_KEY : env.WX_XPAY_SANDBOX_APP_KEY);
export const liveReady = (env) =>
  env.WX_XPAY_LIVE_ENABLED === 'true' && !!env.WX_XPAY_PUSH_TOKEN && configured(env, true);
export const sandboxReady = (env) =>
  !env.WX_XPAY_LIVE_APP_KEY && env.WX_XPAY_LIVE_ENABLED !== 'true' && configured(env, false);
export async function sign(secret, text) {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return hex(await crypto.subtle.sign('HMAC', key, bytes(text)));
}
function view(row) {
  const { id, createdAt, expiresAt, priceCents, fileCount, size, productId, paidAt } = row;
  const status = row.status === 'pending' && expiresAt <= Date.now() ? 'closed' : row.status;
  return {
    id,
    createdAt,
    expiresAt,
    priceCents,
    fileCount,
    size,
    productId,
    paidAt,
    status,
    ...(isLiveId(id)
      ? {
          live: true,
          sandbox: false,
          name: row.name,
          retryUntil: row.retryUntil,
          taskId: active(row) ? row.taskId : undefined,
        }
      : { sandbox: true, name: '沙箱测试 · ' + productId }),
  };
}
async function schedule(tx) {
  const next = Date.now() + retryMs;
  const alarm = await tx.getAlarm?.();
  if (!alarm || alarm > next) await tx.setAlarm(next);
}
export async function createXpay(bridge, owner, wx, quote, selection, bindCheckout) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  const live = !!selection,
    environment = live ? 0 : 1;
  ensure(live ? liveReady(env) : sandboxReady(env), '当前支付环境未开放。', 503);
  const { amountCents: priceCents, fileCount, size } = quote,
    productId = productFor(priceCents, environment);
  ensure(productId && wx.openid && wx.session_key, '微信登录已过期，请重新登录。', 401);
  const id = (live ? 'XP' : 'XS') + crypto.randomUUID().replaceAll('-', '').slice(0, 30),
    createdAt = Date.now();
  const signData = JSON.stringify({
    offerId: env.WX_XPAY_OFFER_ID,
    buyQuantity: 1,
    env: environment,
    currencyType: 'CNY',
    productId,
    goodsPrice: priceCents,
    outTradeNo: id,
    attach: id,
  });
  const paySig = await sign(appKey(env, live), 'requestVirtualPayment&' + signData);
  const signature = await sign(wx.session_key, signData);
  const row = {
    id,
    owner,
    openid: wx.openid,
    createdAt,
    expiresAt: createdAt + 15 * 60000,
    until: createdAt + 7 * day,
    status: 'pending',
    priceCents,
    productId,
    fileCount,
    size,
  };
  let ref;
  if (live) {
    const { path, snapshot, files, name } = selection;
    const paths = selection.paths || files.map((f) => f.path);
    ensure(paths.length === fileCount && new Set(paths).size === fileCount, '文件清单已变化。', 409);
    // Same captured paths, regardless of click order or a new import of the same snapshot.
    const digest = hex(
      await crypto.subtle.digest('SHA-256', bytes(JSON.stringify([owner, path, snapshot, paths.sort()]))),
    );
    Object.assign(row, { path, snapshot, name, selectionKey: 'xpay:live:selection:' + digest });
    // Only reuse the immutable server-side manifest belonging to this same selection.
    const prior = !selection.ref && (await storage.get(row.selectionKey));
    const stored = prior?.id && (await storage.get(manifestKey(prior.id)));
    ref =
      selection.ref ||
      (stored?.until > createdAt + day * 2 && validRef(stored.ref, fileCount)
        ? stored.ref
        : await writeManifest(storage, files, row.until));
    ensure(validRef(ref, fileCount), '文件清单无效。', 409);
  }
  const existing = await storage.transaction(async (tx) => {
    if (live) {
      const link = await tx.get(row.selectionKey);
      const previous = link && (await tx.get(orderKey(link.id)));
      if (
        previous?.owner === owner &&
        (active(previous) || (previous.status === 'pending' && previous.expiresAt > Date.now()))
      ) {
        if (bindCheckout) await bindCheckout(tx, previous);
        return previous;
      }
      if (bindCheckout) await bindCheckout(tx, row);
      await tx.put(row.selectionKey, { id, until: row.expiresAt });
      await tx.put(manifestKey(id), { ref, until: row.until });
    }
    const key = userKey(owner, live),
      index = await tx.get(key);
    ensure(!(await tx.get(orderKey(id))), '单号冲突，请重试。', 409);
    await tx.put(key, {
      until: Math.max(index?.until || 0, row.until),
      ids: [id, ...(index?.ids || [])].slice(0, live ? 300 : 30),
    });
    await tx.put(orderKey(id), row);
    await tx.put(queueKey(id), { id, until: live ? createdAt + day : row.expiresAt });
    await schedule(tx);
  });
  if (existing) return { order: view(existing), existing: true };
  return { order: view(row), payData: { mode: 'short_series_goods', signData, paySig, signature } };
}
export async function xpayOrders(storage, owner, live) {
  const index = await storage.get(userKey(owner, live));
  if (!index) return [];
  const rows = await Promise.all(index.ids.map((id) => storage.get(orderKey(id))));
  return rows.filter((r) => r?.owner === owner && r.until > Date.now()).map(view);
}
export async function paidSelection(storage, owner, id) {
  ensure(isLiveId(id) && owner, '微信订单无效。', 403);
  const row = await load(storage, id, owner);
  ensure(active(row), '订单未授权、已退款或已到期。', 403);
  const manifest = await storage.get(manifestKey(id));
  ensure(manifest?.until > Date.now() && validRef(manifest.ref, row.fileCount), '已购清单不可用。', 410);
  return { ...row, ref: manifest.ref, kind: 'share' };
}
async function deliver(tx, row) {
  const { owner, id, paidAt, selectionKey } = row;
  const until = paidAt + day;
  row.retryUntil = until;
  row.until = paidAt + 180 * day;
  const idx = await tx.get(userKey(owner, true));
  await tx.put(userKey(owner, true), {
    until: Math.max(idx?.until || 0, row.until),
    ids: [id, ...(idx?.ids || []).filter((n) => n !== id)].slice(0, 300),
  });
  if (until <= Date.now()) return;
  const manifest = await tx.get(manifestKey(id));
  ensure(
    manifest?.until > Date.now() && validRef(manifest.ref, row.fileCount),
    '订单清单已失效，请联系客服。',
  );
  row.taskId = crypto.randomUUID().replaceAll('-', '');
  await tx.put(selectionKey, { id, until });
  await tx.put('mini:user:' + owner + ':task:' + row.taskId, {
    id: row.taskId,
    orderId: id,
    title: row.name,
    createdAt: Date.now(),
    until,
    ref: manifest.ref,
    size: row.size,
    fileCount: row.fileCount,
  });
}
async function post(path, body, params = {}) {
  try {
    const r = await fetch('https://api.weixin.qq.com' + path + '?' + new URLSearchParams(params), {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(9000),
    });
    if (r.ok) {
      const result = await r.json();
      if (result && typeof result === 'object') return result;
    }
  } catch {} // Never include the request URL, token or provider body in a user error.
  ensure(false, '微信支付服务连接失败，请稍后查单。');
}
async function withToken(bridge, live, send) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  ensure(configured(env, live), '微信支付查单未配置。', 503);
  const key = prefix(live) + 'token:' + env.WX_MINI_APP_ID;
  for (let attempt = 0; attempt < 2; attempt++) {
    let token = await storage.get(key);
    if (!token || token.until <= Date.now()) {
      const result = await post(
        '/cgi-bin/stable_token',
        JSON.stringify({
          grant_type: 'client_credential',
          appid: env.WX_MINI_APP_ID,
          secret: env.WX_MINI_APP_SECRET,
          force_refresh: false,
        }),
      );
      ensure(
        result.access_token && result.expires_in > 120,
        '微信接口凭证获取失败，请检查小程序配置。' +
          (Number.isSafeInteger(result.errcode) ? `（${result.errcode}）` : ''),
      );
      token = { value: result.access_token, until: Date.now() + (result.expires_in - 120) * 1000 };
      await storage.put(key, token);
    }
    const data = await send(token.value);
    if ([40001, 40014, 42001].includes(data.errcode)) {
      await storage.delete(key);
      continue;
    }
    return data;
  }
  ensure(false, '微信接口凭证已过期。');
}
async function invoke(bridge, path, input) {
  const live = input.env === 0,
    body = JSON.stringify(input);
  ensure(configured(bridge.env, live), '微信支付查单未配置。', 503);
  const pay_sig = await sign(appKey(bridge.env, live), path + '&' + body);
  const data = await withToken(bridge, live, (access_token) => post(path, body, { access_token, pay_sig }));
  ensure(
    data.errcode === 0,
    '微信接口未确认订单' +
      (Number.isSafeInteger(data.errcode) ? `（${data.errcode}）` : '') +
      '，请稍后刷新。',
  );
  return data;
}
export function webVersion(env) {
  return liveReady(env) && ['trial', 'release'].includes(env.WX_XPAY_WEB_VERSION)
    ? env.WX_XPAY_WEB_VERSION
    : '';
}
export async function checkoutImage(bridge, scene) {
  const env_version = webVersion(bridge.env);
  ensure(env_version, '微信扫码支付未开放。', 503);
  const result = await withToken(bridge, true, async (token) => {
    try {
      const response = await fetch(
        'https://api.weixin.qq.com/wxa/getwxacodeunlimit?' + new URLSearchParams({ access_token: token }),
        {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(12000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scene,
            page: 'pages/checkout/checkout',
            env_version,
            check_path: env_version === 'release',
            width: 430,
          }),
        },
      );
      if (response.ok) {
        const data = new Uint8Array(await response.arrayBuffer());
        if (data.length < 512000) {
          const format =
            data[0] === 255 && data[1] === 216 ? 'jpeg' : data[0] === 137 && data[1] === 80 ? 'png' : null;
          if (format) {
            let raw = '';
            for (let i = 0; i < data.length; i += 8192)
              raw += String.fromCharCode(...data.subarray(i, i + 8192));
            return { image: 'data:image/' + format + ';base64,' + btoa(raw) };
          }
          const error = JSON.parse(new TextDecoder().decode(data));
          return { errcode: error.errcode };
        }
      }
    } catch {} // Never log the token-bearing URL or response.
    ensure(false, '小程序码生成失败，请稍后重试。');
  });
  ensure(
    result.image,
    '微信暂时无法生成小程序码' +
      (Number.isSafeInteger(result.errcode) ? '（' + result.errcode + '）' : '') +
      '。',
  );
  return result.image;
}
async function load(storage, id, owner) {
  ensure(isSandboxId(id) || isLiveId(id), '微信订单号无效。', 400);
  const row = await storage.get(orderKey(id));
  ensure(row && row.until > Date.now() && (!owner || owner === row.owner), '微信订单不存在。', 404);
  return row;
}
async function reconcile(bridge, row, push = false, expectedWxId) {
  const {
    ctx: { storage },
  } = bridge;
  const { id, openid } = row,
    live = isLiveId(id),
    environment = live ? 0 : 1,
    delivered = live ? 'paid' : 'tested';
  const { order: o } = await invoke(bridge, '/xpay/query_order', {
    openid,
    env: environment,
    order_id: id,
  });
  // The query response uses env_type=2 for sandbox, unlike env=1 in the request.
  ensure(
    o &&
      o.order_id === id &&
      o.env_type === environment + 1 &&
      (o.order_type === 0 || (live && o.order_type === 7 && row.priceCents >= 100)) &&
      (!o.openid || o.openid === openid),
    '微信订单环境或身份不匹配。',
  );
  if (expectedWxId) ensure(o.wx_order_id === expectedWxId);
  if ([0, 1].includes(o.status)) return view(row);
  const refunded =
    [5, 8].includes(o.status) ||
    o.refund_fee > 0 ||
    (o.paid_fee > 0 && o.left_fee != null && o.left_fee < o.paid_fee);
  const closed = o.status === 6;
  if (!refunded && !closed) {
    ensure(
      [2, 3, 4].includes(o.status) &&
        o.order_fee === row.priceCents &&
        o.paid_fee === row.priceCents &&
        Number.isSafeInteger(o.paid_time) &&
        o.paid_time > 0 &&
        o.paid_time * 1000 >= row.createdAt - 300000 &&
        o.paid_time * 1000 <= Date.now() + 300000 &&
        typeof o.wx_order_id === 'string' &&
        o.wx_order_id.length > 0 &&
        o.wx_order_id.length <= 128,
      '微信支付金额或状态不匹配。',
    );
  }
  const saved = await storage.transaction(async (tx) => {
    const current = await load(tx, id, row.owner);
    if (current.status === 'refunded' || current.status === 'closed') return current;
    if (current.wxOrderId) ensure(current.wxOrderId === o.wx_order_id);
    if (refunded || closed) {
      current.status = refunded ? 'refunded' : 'closed';
      current.ack = false;
    } else {
      const key = prefix(live) + 'wx:' + o.wx_order_id,
        prior = await tx.get(key);
      ensure(!prior || prior.id === id, '微信平台单号已关联其他订单。', 409);
      if (current.paidAt) ensure(current.paidAt === o.paid_time * 1000);
      current.wxOrderId = o.wx_order_id;
      current.paidAt = o.paid_time * 1000;
      if (live && current.status === 'pending') await deliver(tx, current);
      current.status = delivered;
      if (!prior) await tx.put(key, { id, until: current.until });
      current.ack = !!current.ack || push || o.status === 4;
    }
    await tx.put(orderKey(id), current);
    if (refunded || closed || (current.ack && !active(current))) await tx.delete(queueKey(id));
    else {
      await tx.put(queueKey(id), {
        id,
        checked: Date.now(),
        until: current.ack ? current.retryUntil : current.paidAt + 7 * day,
      });
      await schedule(tx);
    }
    return current;
  });
  if (saved.status === delivered && !saved.ack) {
    try {
      await invoke(bridge, '/xpay/notify_provide_goods', {
        env: environment,
        wx_order_id: saved.wxOrderId,
      });
      await storage.transaction(async (tx) => {
        const latest = await load(tx, id, row.owner);
        if (latest.status === delivered) {
          await tx.put(orderKey(id), { ...latest, ack: true });
          if (active(latest))
            await tx.put(queueKey(id), { id, checked: Date.now(), until: latest.retryUntil });
          else await tx.delete(queueKey(id));
        }
      });
    } catch {
      /* Entitlement is committed. Leave the acknowledgement queued for retry. */
    }
  }
  return view(await load(storage, id, row.owner));
}
export async function xpayDetail(bridge, owner, id) {
  const row = await load(bridge.ctx.storage, id, owner);
  if (['refunded', 'closed'].includes(row.status)) return { order: view(row) };
  ensure(await bridge.allow(prefix(isLiveId(id)) + 'check:' + owner, 120), '查单频繁，请稍后再试。', 429);
  return { order: await reconcile(bridge, row) };
}
export async function reconcileXpay(bridge) {
  for (const live of [true, false]) if (configured(bridge.env, live)) await reconcileQueue(bridge, live);
}
async function reconcileQueue(bridge, live) {
  const storage = bridge.ctx.storage,
    queue = await storage.list({ prefix: prefix(live) + 'queue:' });
  const pending = [...queue.values()]
    .filter((item) => item.until > Date.now())
    .sort((a, b) => (a.checked || 0) - (b.checked || 0));
  if (!pending.length) return;
  await schedule(storage);
  for (const item of pending.slice(0, 8)) {
    try {
      await storage.put(queueKey(item.id), { ...item, checked: Date.now() });
      await reconcile(bridge, await load(storage, item.id));
    } catch {
      /* retry on the next alarm; the platform may not yet have created this order */
    }
  }
}
// Plain-mode push signature covers timestamp/nonce, NOT message contents. Use only as a hint to query WeChat.
export async function xpayPush(bridge, request) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  const token = env.WX_XPAY_PUSH_TOKEN;
  if (!token || !(configured(env, true) || configured(env, false)))
    return new Response('Unavailable', { status: 503 });
  const q = new URL(request.url).searchParams,
    timestamp = q.get('timestamp'),
    nonce = q.get('nonce'),
    signature = q.get('signature');
  if (
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
    !nonce ||
    nonce.length > 128 ||
    !/^([a-f0-9]{40})$/.test(signature)
  )
    return new Response('Forbidden', { status: 403 });
  const expected = hex(await crypto.subtle.digest('SHA-1', bytes([token, timestamp, nonce].sort().join(''))));
  let diff = 0;
  for (let i = 0; i < 40; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (diff) return new Response('Forbidden', { status: 403 });
  if (request.method === 'GET')
    return new Response(q.get('echostr') || '', {
      headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
    });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  let json = false;
  const reply = (ok) => {
    const ErrCode = ok ? 0 : 1,
      ErrMsg = ok ? 'success' : 'retry';
    return json
      ? Response.json({ ErrCode, ErrMsg })
      : new Response(`<xml><ErrCode>${ErrCode}</ErrCode><ErrMsg>${ErrMsg}</ErrMsg></xml>`, {
          headers: { 'Content-Type': 'application/xml' },
        });
  };
  try {
    let raw = '',
      n = 0;
    const decoder = new TextDecoder();
    for await (const part of request.body || []) {
      n += part.length;
      ensure(n <= 32768);
      raw += decoder.decode(part, { stream: true });
    }
    raw += decoder.decode();
    json = raw.trimStart().startsWith('{');
    const data = json ? JSON.parse(raw) : null;
    // Only extract the event and correlation fields, never evaluate XML entities or use it as payment proof.
    function field(name) {
      if (json) return data[name] ?? data.GoodsInfo?.[name];
      const match = raw.match(
        new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[([^]*?)\\]\\]>|([^<]*))\\s*</${name}>`),
      );
      return match?.[1] ?? match?.[2]?.trim();
    }
    const event = field('Event'),
      refund = event === 'xpay_refund_notify';
    if (!refund && event !== 'xpay_goods_deliver_notify') return new Response('success');
    const id = field(refund ? 'MchOrderId' : 'OutTradeNo');
    const live = isLiveId(id),
      delivered = live ? 'paid' : 'tested';
    ensure(live || isSandboxId(id));
    const row = await load(storage, id);
    ensure(field('OpenId') === row.openid);
    const wxId = refund ? field('WxOrderId') : json ? data.WeChatPayInfo?.MchOrderNo : field('MchOrderNo');
    if (row.wxOrderId && wxId) ensure(row.wxOrderId === wxId);
    if (!refund)
      ensure(
        String(field('Env')) === (live ? '0' : '1') &&
          field('ProductId') === row.productId &&
          String(field('Quantity')) === '1' &&
          Number(field('ActualPrice')) === row.priceCents &&
          field('Attach') === id,
      );
    if (refund && String(field('RetCode')) !== '0') return reply(true);
    if (row.status === 'refunded' || (!refund && row.status === delivered && row.ack)) return reply(true);
    const current = await reconcile(bridge, row, !refund, wxId);
    return reply(current.status === (refund ? 'refunded' : delivered));
  } catch {
    return reply(false);
  }
}
