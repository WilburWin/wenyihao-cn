// WeChat virtual goods, SANDBOX ONLY. This ledger must never issue production download grants.
const sandbox = 1,
  day = 86400000,
  retryMs = 300000;
const bytes = (s) => new TextEncoder().encode(s);
const hex = (data) => Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, '0')).join('');
const ensure = (condition, message = '微信沙箱查单异常，请稍后刷新。', status = 502) => {
  if (!condition) throw Object.assign(Error(message), { status });
};
export const isSandboxId = (id) => typeof id === 'string' && /^XS[a-f0-9]{30}$/.test(id);
const orderKey = (id) => 'xpay:test:order:' + id;
const queueKey = (id) => 'xpay:test:queue:' + id;
const userKey = (owner) => 'xpay:test:user:' + owner;
const products = { 50: 'cmd_050', 100: 'cmd_100', 200: 'cmd_200', 300: 'cmd_300', 500: 'cmd_500' };
export function sandboxReady(env) {
  return !!(
    env.WX_MINI_APP_ID === 'wx932feed8ee8a8bb3' &&
    env.WX_MINI_APP_SECRET &&
    env.WX_XPAY_OFFER_ID === '1450779993' &&
    env.WX_XPAY_SANDBOX_APP_KEY
  );
}
function requireConfig(env) {
  ensure(sandboxReady(env), '微信虚拟支付沙箱未配置。', 503);
}
export async function sign(secret, text) {
  const key = await crypto.subtle.importKey(
    'raw',
    bytes(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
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
    sandbox: true,
    name: '沙箱测试 · ' + productId,
  };
}
async function schedule(tx) {
  const next = Date.now() + retryMs;
  const alarm = await tx.getAlarm?.();
  if (!alarm || alarm > next) await tx.setAlarm(next);
}
export async function createSandbox(bridge, owner, wx, quote) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  requireConfig(env);
  const { amountCents: priceCents, fileCount, size } = quote,
    productId = products[priceCents];
  ensure(productId && wx.openid && wx.session_key, '微信登录已过期，请重新登录。', 401);
  const id = 'XS' + crypto.randomUUID().replaceAll('-', '').slice(0, 30),
    createdAt = Date.now();
  const signData = JSON.stringify({
    offerId: env.WX_XPAY_OFFER_ID,
    buyQuantity: 1,
    env: sandbox,
    currencyType: 'CNY',
    productId,
    goodsPrice: priceCents,
    outTradeNo: id,
    attach: id,
  });
  const paySig = await sign(env.WX_XPAY_SANDBOX_APP_KEY, 'requestVirtualPayment&' + signData);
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
  await storage.transaction(async (tx) => {
    const index = await tx.get(userKey(owner));
    ensure(!(await tx.get(orderKey(id))), '单号冲突，请重试。', 409);
    await tx.put(userKey(owner), { until: row.until, ids: [id, ...(index?.ids || [])].slice(0, 30) });
    await tx.put(orderKey(id), row);
    await tx.put(queueKey(id), { id, until: row.expiresAt });
    await schedule(tx);
  });
  return { order: view(row), payData: { mode: 'short_series_goods', signData, paySig, signature } };
}
export async function sandboxOrders(storage, owner) {
  const index = await storage.get(userKey(owner));
  if (!index) return [];
  const rows = await Promise.all(index.ids.map((id) => storage.get(orderKey(id))));
  return rows.filter((r) => r?.owner === owner && r.until > Date.now()).map(view);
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
async function invoke(bridge, path, input) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  requireConfig(env);
  const key = 'xpay:test:token:' + env.WX_MINI_APP_ID;
  const body = JSON.stringify(input),
    pay_sig = await sign(env.WX_XPAY_SANDBOX_APP_KEY, path + '&' + body);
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
    const data = await post(path, body, { access_token: token.value, pay_sig });
    if ([40001, 40014, 42001].includes(data.errcode)) {
      await storage.delete(key);
      continue;
    }
    ensure(
      data.errcode === 0,
      '微信沙箱接口未确认订单' +
        (Number.isSafeInteger(data.errcode) ? `（${data.errcode}）` : '') +
        '，请稍后刷新。',
    );
    return data;
  }
  ensure(false, '微信接口凭证已过期。');
}
async function load(storage, id, owner) {
  ensure(isSandboxId(id), '沙箱订单号无效。', 400);
  const row = await storage.get(orderKey(id));
  ensure(row && row.until > Date.now() && (!owner || owner === row.owner), '沙箱订单不存在。', 404);
  return row;
}
async function reconcile(bridge, row, push = false, expectedWxId) {
  const {
    ctx: { storage },
  } = bridge;
  const { id, openid } = row;
  const { order: o } = await invoke(bridge, '/xpay/query_order', { openid, env: sandbox, order_id: id });
  // The query response uses env_type=2 for sandbox, unlike env=1 in the request.
  ensure(
    o && o.order_id === id && o.env_type === 2 && o.order_type === 0 && (!o.openid || o.openid === openid),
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
      const key = 'xpay:test:wx:' + o.wx_order_id,
        prior = await tx.get(key);
      ensure(!prior || prior.id === id, '微信平台单号已关联其他订单。', 409);
      if (!prior) await tx.put(key, { id, until: current.until });
      // The sandbox receipt is the complete test entitlement. No DL order, friend code or file grant.
      current.status = 'tested';
      current.wxOrderId = o.wx_order_id;
      current.paidAt = o.paid_time * 1000;
      current.ack = !!current.ack || push || o.status === 4;
    }
    await tx.put(orderKey(id), current);
    if (current.ack || refunded || closed) await tx.delete(queueKey(id));
    else {
      await tx.put(queueKey(id), { id, until: current.until });
      await schedule(tx);
    }
    return current;
  });
  if (saved.status === 'tested' && !saved.ack) {
    await invoke(bridge, '/xpay/notify_provide_goods', { env: sandbox, wx_order_id: saved.wxOrderId });
    await storage.transaction(async (tx) => {
      const latest = await load(tx, id, row.owner);
      if (latest.status === 'tested') {
        await tx.put(orderKey(id), { ...latest, ack: true });
        await tx.delete(queueKey(id));
      }
    });
  }
  return view(saved);
}
export async function sandboxDetail(bridge, owner, id) {
  const row = await load(bridge.ctx.storage, id, owner);
  if (['refunded', 'closed'].includes(row.status)) return { order: view(row) };
  ensure(await bridge.allow('xpay:test:check:' + owner, 120), '查单频繁，请稍后再试。', 429);
  return { order: await reconcile(bridge, row) };
}
export async function reconcileSandbox(bridge) {
  if (!sandboxReady(bridge.env)) return;
  const storage = bridge.ctx.storage,
    queue = await storage.list({ prefix: 'xpay:test:queue:' });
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
export async function sandboxPush(bridge, request) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  const token = env.WX_XPAY_PUSH_TOKEN;
  if (!token || !sandboxReady(env)) return new Response('Unavailable', { status: 503 });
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
  const expected = hex(
    await crypto.subtle.digest('SHA-1', bytes([token, timestamp, nonce].sort().join(''))),
  );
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
    ensure(isSandboxId(id));
    const row = await load(storage, id);
    ensure(field('OpenId') === row.openid);
    const wxId = refund ? field('WxOrderId') : json ? data.WeChatPayInfo?.MchOrderNo : field('MchOrderNo');
    if (row.wxOrderId && wxId) ensure(row.wxOrderId === wxId);
    if (!refund)
      ensure(
        String(field('Env')) === '1' &&
          field('ProductId') === row.productId &&
          String(field('Quantity')) === '1' &&
          Number(field('ActualPrice')) === row.priceCents &&
          field('Attach') === id,
      );
    if (refund && String(field('RetCode')) !== '0') return reply(true);
    if (row.status === 'refunded' || (!refund && row.status === 'tested' && row.ack)) return reply(true);
    const current = await reconcile(bridge, row, !refund, wxId);
    return reply(current.status === (refund ? 'refunded' : 'tested'));
  } catch {
    return reply(false);
  }
}

// Operator-only provisioning. The optional setup credential is distinct from all payment and push keys.
// Never accept a caller-supplied image URL, price, environment, product name or API path.
export async function sandboxCatalog(bridge, action) {
  if (action === 'status') {
    const data = await invoke(bridge, '/xpay/query_upload_goods', { env: sandbox });
    const items = (data.upload_item || [])
      .filter((item) => Object.values(products).includes(item.id))
      .map(({ id, price, upload_status, errmsg }) => ({
        id, price, status: upload_status,
        ...(upload_status === 3 ? { reason: String(errmsg || '').slice(0, 160) } : {}),
      }));
    return { status: data.status, items };
  }
  const cents = Number(action);
  ensure(Object.hasOwn(products, cents) && String(cents) === action, '未知测试档位。', 400);
  const title = {
    50: '单文件',
    100: '多文件50GB内',
    200: '多文件500GB内',
    300: '多文件1TB内',
    500: '多文件超过1TB',
  }[cents];
  await invoke(bridge, '/xpay/start_upload_goods', {
    upload_item: [
      {
        id: products[cents],
        name: '易下载' + title + '测试',
        price: cents,
        remark: '微信沙箱测试道具，验证文件任务服务流程，不提供正式下载权益。',
        item_url: 'https://wenyihao.cn/tools/cmd-service-200.png',
      },
    ],
    env: sandbox,
  });
  return { accepted: true, id: products[cents] };
}
