import test from 'node:test';
import assert from 'node:assert/strict';
import { DownloadBridge } from '../worker/downloads.js';
import { sign, reconcileXpay, productFor } from '../worker/mini-xpay.js';
import { createHash, createHmac } from 'node:crypto';
import { collectFiles } from '../public/tools/manifest.js';
import { prepareTask, windowsTask } from '../public/tools/download-tasks.js';
const hash = (s) => createHash('sha256').update(s).digest('hex');
const root = '/链接导入/share-123456abcdef',
  files = ['a.txt', 'dir/b.txt'].map((n, i) => ({
    path: root + '/' + n,
    name: n.split('/').pop(),
    size: 100 + i,
  }));
const origin = 'https://example.com',
  token = 'e'.repeat(64),
  code = 'ABCD-EFGH-JKLM-NPQR';
function setup() {
  const rows = new Map();
  let queue = Promise.resolve();
  const storage = {
    get: async (k) => structuredClone(rows.get(k)),
    put: async (k, v) => rows.set(k, structuredClone(v)),
    delete: async (k) => rows.delete(k),
    setAlarm: async () => {},
    list: async ({ prefix }) => new Map([...rows].filter(([key]) => key.startsWith(prefix))),
    transaction(fn) {
      const next = queue.then(() => fn(storage));
      queue = next.catch(() => {});
      return next;
    },
  };
  const env = {
    PAYMENT_SITE_ORIGIN: origin,
    ALIPAY_ENV: 'sandbox',
    ALIPAY_APP_ID: '2026000000000001',
    ALIPAY_SELLER_ID: '2088000000000001',
    ALIPAY_PRIVATE_KEY: 'fixture',
    ALIPAY_PUBLIC_KEY: 'fixture',
  };
  const bridge = new DownloadBridge({ storage }, env);
  bridge.agent = async (m) => {
    if (m.action === 'import') return { path: root };
    if (m.action === 'inventory')
      return { path: root, fileCount: 2, firstPath: files[0].path, snapshot: 'a'.repeat(64) };
    if (m.action === 'bundle-files') return { path: root, total: 2, files };
    if (m.action === 'bundle-link') {
      assert.equal(m.snapshot, 'a'.repeat(64));
      assert.equal(m.path, root);
      assert.ok(files.some((f) => f.path === m.filePath));
      return { url: 'https://d.baidu.com/download' };
    }
    if (m.action === 'link') return { url: 'https://d.baidu.com/download' };
    throw Error(m.action);
  };
  const start = Date.now();
  rows.set('mini:session:' + hash(token), { owner: 'owner', until: start + 600000 });
  rows.set('friend-code:' + hash(code), { until: start + 300000 });
  async function run(action, body = {}, status = 200, auth = token) {
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth };
    if (['pair', 'poll'].includes(action)) headers.Origin = origin;
    const res = await bridge.fetch(
      new Request(origin + '/api/tools/mini/' + action, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }),
    );
    const result = await res.json();
    assert.equal(res.status, status, JSON.stringify(result).slice(0, 110));
    return result;
  }
  const get = (task, f) =>
    bridge.fetch(
      new Request(origin + task.endpoint + '?' + new URLSearchParams({ task: task.token, path: f.path })),
    );
  return { run, rows, get, bridge };
}
async function friend(run) {
  await run('verify', { code });
  const { shareId } = await run('import', { link: 'https://pan.baidu.com/s/1AbCd', code: 'aBcD' });
  assert.equal((await run('files', { shareId, page: 1 })).files.length, 2);
  assert.equal((await run('quote', { shareId, fileIds: [0] })).amountCents, 50);
  await run('task', { shareId, fileIds: [0, 0] }, 400);
  return run('task', { shareId, fileIds: [1] });
}
test('mini: scoped friend grants, private desktop receipt, single-use and revocation', async () => {
  const { run, rows, get } = setup();
  const { id } = await friend(run);
  const pair = await run('pair');
  assert.match(pair.image, /^data:image\/gif/);
  assert.equal((await run('poll', pair)).waiting, true);
  await run('poll', { ...pair, secret: 'f'.repeat(32) }, 410);
  await run('sync', { id, code: pair.code });
  await run('sync', { id, code: pair.code }, 410);
  const { task, files: list } = await run('poll', pair);
  await run('poll', pair, 410);
  assert.equal(prepareTask(task, list, origin).entries.length, 1);
  assert.equal((await get(task, files[0])).status, 403);
  assert.equal((await get(task, files[1])).status, 302);
  rows.delete('friend-code:' + hash(code));
  assert.equal((await run('tasks')).list.length, 0);
  assert.equal((await get(task, files[1])).status, 410);
  await run('regenerate', { id }, 403);
  assert.equal((await run('friend')).active, false);
});
test('mini: only active restored purchases, no payment creation, refunds stop downloads', async () => {
  const { run, rows, get } = setup();
  const orderId = 'DL' + 'a'.repeat(32);
  const order = {
    id: orderId,
    buyer: 'original',
    status: 'paid',
    kind: 'file',
    name: files[0].name,
    path: files[0].path,
    size: 100,
    amountCents: 50,
    paidAt: Date.now() - 100,
  };
  rows.set('order:' + orderId, order);
  assert.equal((await run('orders')).orders.length, 0);
  await run('recover', { id: orderId });
  assert.equal((await run('orders')).orders[0].id, orderId);
  assert.equal((await run('files', { orderId, page: 1 })).root, root);
  const { id } = await run('task', { orderId, fileIds: [0] });
  const pair = await run('pair');
  await run('sync', { id, code: pair.code });
  const { task } = await run('poll', pair);
  order.status = 'refunded';
  assert.equal((await get(task, files[0])).status, 403);
  await run('regenerate', { id }, 403);
  await run('order', {}, 404);
});
test('mini: missing or expired login, invalid friend access, stale pair and logout', async () => {
  const { run, rows } = setup();
  await run('login', { code: 'unused' }, 503);
  await run('orders', {}, 401, '');
  await run('verify', { code: 'wrong' }, 403);
  const { id } = await friend(run);
  const pair = await run('pair');
  rows.get('mini:pair:' + pair.code).until = 0;
  await run('sync', { id, code: pair.code }, 410);
  await run('logout');
  await run('tasks', {}, 401);
});
test('mini: verified login uses an opaque session, no platform data returned', async (t) => {
  const { run, bridge } = setup();
  bridge.env.WX_MINI_APP_ID = 'fixture';
  bridge.env.WX_MINI_APP_SECRET = 'fixture';
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ openid: 'fixture-user', session_key: 'fixture-session' }),
  );
  const result = await run('login', { code: 'unit-test' });
  assert.deepEqual(Object.keys(result).sort(), ['now', 'token', 'until']);
  assert.deepEqual((await run('orders', {}, 200, result.token)).orders, []);
});

test('mini: a different friend code cannot inherit old shares or tasks', async () => {
  const { run, rows } = setup();
  const { id } = await friend(run);
  const { list } = await run('recent');
  const other = 'BBBB-CCCC-DDDD-EEEE';
  rows.set('friend-code:' + hash(other), { until: Date.now() + 60000 });
  await run('verify', { code: other });
  assert.deepEqual((await run('tasks')).list, []);
  assert.deepEqual((await run('recent')).list, []);
  await run('files', { shareId: list[0].id, page: 1 }, 403);
  await run('regenerate', { id }, 403);
  const pair = await run('pair');
  await run('sync', { id, code: pair.code }, 403);
  await run('verify', { code });
  await run('sync', { id, code: pair.code });
});
test('mini: rotating a permanent code cancels previously synced download grants', async () => {
  const { run, bridge, get } = setup();
  bridge.env.DOWNLOAD_ACCESS_CODE = code;
  const { id } = await friend(run);
  const pair = await run('pair');
  await run('sync', { id, code: pair.code });
  const { task } = await run('poll', pair);
  assert.equal((await get(task, files[1])).status, 302);
  bridge.env.DOWNLOAD_ACCESS_CODE = 'replacement';
  assert.equal((await get(task, files[1])).status, 410);
});

test('mini: regular import creates a scoped preview without permitting downloads', async () => {
  const { run, bridge } = setup();
  bridge.env.TOOLS_PAYMENT_ENABLED = 'true';
  bridge.agentOnline = () => true;
  const { shareId } = await run('import', { link: 'https://pan.baidu.com/s/1AbCd', code: 'mIx9' });
  const page = await run('files', { shareId, page: 1 });
  assert.equal(page.authorized, false);
  assert.equal(page.files.length, 2);
  await run('task', { shareId, fileIds: [0] }, 403);
});
test('mini: import explains unsupported shares, incorrect extraction codes and offline agents', async () => {
  const { run, bridge } = setup();
  await run('verify', { code });
  const link = 'https://pan.baidu.com/s/1AbCd';
  await run('import', { link: 'https://pan.baidu.com/share/link?shareid=1&uk=2', code: '' }, 400);
  bridge.agent = async () => {
    throw Object.assign(Error('Upstream failed'), { code: 'SHARE_CODE_INVALID' });
  };
  assert.match((await run('import', { link, code: 'xYz1' }, 502)).message, /提取码不正确/);
  bridge.agent = async () => {
    throw Error('Agent offline');
  };
  assert.match((await run('import', { link, code: '' }, 503)).message, /未连接/);
});

test('mini: workerd-compatible login does not follow redirects or leak upstream details', async (t) => {
  const { run, bridge } = setup();
  bridge.env.WX_MINI_APP_ID = 'fixture';
  bridge.env.WX_MINI_APP_SECRET = 'fixture-secret';
  let response;
  const modes = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    modes.push(options.redirect);
    if (response instanceof Error) throw response;
    return response;
  });
  const login = (status) => run('login', { code: 'fixture-code' }, status);
  response = Response.redirect('https://example.invalid/', 302);
  assert.match((await login(502)).message, /登录服务响应异常/);
  response = new Response('<html>offline</html>');
  assert.match((await login(502)).message, /返回格式异常/);
  response = new Error('fixture-secret');
  assert.match((await login(502)).message, /连接失败/);
  response = Response.json({ errcode: 40029, errmsg: 'fixture-secret' });
  const denied = await login(401);
  assert.match(denied.message, /40029/);
  assert.doesNotMatch(JSON.stringify(denied), /fixture-secret/);
  assert.deepEqual(modes, Array(4).fill('manual'));
});

test('xpay: both official HMAC examples match byte for byte', async () => {
  const body = '{"openid": "xxx", "user_ip": "127.0.0.1", "env": 0}';
  assert.equal(
    await sign('12345', '/xpay/query_user_balance&' + body),
    'c37809f27c6d7fd1837ad2500a04512b66b34fd793a39a385fade56dca89a4b5',
  );
  assert.equal(
    await sign('9hAb/NEYUlkaMBEsmFgzig==', body),
    '089d9e8dc5d308977360c4b79ec600a93d736802802a807d634192328032f6c7',
  );
});
const mac = (key, text) => createHmac('sha256', key).update(text).digest('hex');
async function sandbox(t, live = false) {
  const ctx = setup(),
    { run, bridge, rows } = ctx;
  const appid = 'wx932feed8ee8a8bb3',
    openid = 'wx-fixture',
    key = live ? 'fake-live-key' : 'fake-test-key';
  Object.assign(bridge.env, {
    WX_MINI_APP_ID: appid,
    WX_MINI_APP_SECRET: 'fixture',
    WX_XPAY_OFFER_ID: '1450779993',
    WX_XPAY_SANDBOX_APP_KEY: 'fake-test-key',
    ...(live ? { WX_XPAY_LIVE_ENABLED: 'true', WX_XPAY_LIVE_APP_KEY: key } : {}),
    WX_XPAY_PUSH_TOKEN: 'test-token',
  });
  rows.get('mini:session:' + hash(token)).owner = hash(appid + ':' + openid);
  const calls = [],
    order = {
      status: 2,
      env_type: live ? 1 : 2,
      order_type: 0,
      order_fee: 50,
      paid_fee: 50,
      paid_time: Math.floor(Date.now() / 1000),
      wx_order_id: 'wx-test-order',
    };
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const u = new URL(url);
    assert.equal(u.host, 'api.weixin.qq.com');
    assert.equal(opts.redirect, 'manual');
    if (u.pathname === '/sns/jscode2session')
      return Response.json({
        openid: u.searchParams.get('js_code') === 'switch' ? 'other' : openid,
        session_key: 'session-fixture',
      });
    if (u.pathname === '/cgi-bin/stable_token')
      return Response.json({ access_token: 'fixture-access', expires_in: 7200 });
    if (u.pathname === '/wxa/getwxacodeunlimit') {
      assert.equal(u.searchParams.get('access_token'), 'fixture-access');
      const qr = JSON.parse(opts.body);
      assert.match(qr.scene, /^[a-f0-9]{32}$/);
      assert.deepEqual(qr, {
        scene: qr.scene,
        page: 'pages/checkout/checkout',
        env_version: bridge.env.WX_XPAY_WEB_VERSION,
        check_path: bridge.env.WX_XPAY_WEB_VERSION === 'release',
        width: 430,
      });
      return new Response(new Uint8Array([255, 216, 255, 217]));
    }
    assert.equal(u.searchParams.get('pay_sig'), mac(key, u.pathname + '&' + opts.body));
    assert.equal(u.searchParams.get('access_token'), 'fixture-access');
    const body = JSON.parse(opts.body);
    assert.equal(body.env, live ? 0 : 1);
    calls.push(u.pathname);
    if (u.pathname === '/xpay/query_order') {
      assert.equal(body.openid, openid);
      return Response.json({ errcode: 0, order: { order_id: body.order_id, ...order } });
    }
    assert.equal(u.pathname, '/xpay/notify_provide_goods');
    return Response.json({ errcode: 0 });
  });
  const { shareId } = await run('import', { link: 'https://pan.baidu.com/s/1AbCd', code: 'tEsT' });
  const input = { env: live ? 0 : 1, shareId, fileIds: [0], loginCode: 'fresh-login', expectedCents: 50 };
  const create = (extra = {}, status = 200) =>
    run(live ? 'live-order' : 'sandbox-order', { ...input, ...extra }, status);
  const timestamp = String(Math.floor(Date.now() / 1000)),
    nonce = '12345678';
  const signature = createHash('sha1').update(['test-token', timestamp, nonce].sort().join('')).digest('hex');
  const push = (body, auth = signature) =>
    bridge.fetch(
      new Request(
        origin +
          '/api/tools/mini/xpay-notify?' +
          new URLSearchParams({ timestamp, nonce, signature: auth, echostr: 'ok' }),
        body ? { method: 'POST', body } : {},
      ),
    );
  return { ...ctx, order, create, input, calls, push };
}
test('xpay: fresh account, signed amount, unique test receipts, no real grants', async (t) => {
  const { create, run, input, rows, order, calls } = await sandbox(t);
  await create({ env: 0 }, 400);
  await create({ expectedCents: 1 }, 409);
  await create({ loginCode: 'switch' }, 401);
  const {
    order: { id },
    payData: p,
  } = await create({ goodsPrice: 1, productId: 'forged' });
  const data = JSON.parse(p.signData);
  assert.match(id, /^XS[a-f0-9]{30}$/);
  assert.equal(data.outTradeNo, id);
  assert.equal(data.goodsPrice, 50);
  assert.equal(data.productId, 'cmd_050');
  assert.equal(data.env, 1);
  assert.equal(p.paySig, mac('fake-test-key', 'requestVirtualPayment&' + p.signData));
  assert.equal(p.signature, mac('session-fixture', p.signData));
  const detail = async (status = 200) => run('detail', { id }, status);
  order.env_type = 1;
  await detail(502);
  order.env_type = 2;
  order.paid_fee = 49;
  await detail(502);
  order.paid_fee = 50;
  order.status = 1;
  assert.equal((await detail()).order.status, 'pending');
  order.status = 2;
  assert.equal((await detail()).order.status, 'tested');
  await detail();
  assert.equal(calls.filter((x) => x.endsWith('provide_goods')).length, 1);
  const list = await run('orders');
  assert.equal(list.orders[0].status, 'tested');
  assert.doesNotMatch(JSON.stringify(list), /fixture|openid|session_key/);
  assert.equal((await run('tasks')).list.length, 0);
  await run('task', input, 403);
  assert.ok(!rows.has('order:' + id));
  const next = await create();
  assert.notEqual(next.order.id, id);
  await run('detail', { id: next.order.id }, 409);
  rows.get('mini:session:' + hash(token)).owner = 'other';
  await detail(404);
});
test('xpay: validate push, confirm via query, deduplicate delivery, reconcile refund', async (t) => {
  const { create, push, order, calls, run } = await sandbox(t);
  const {
    order: { id },
  } = await create();
  assert.equal((await push(null, 'bad')).status, 403);
  assert.equal(await (await push()).text(), 'ok');
  const msg = `<xml><Event><![CDATA[xpay_goods_deliver_notify]]></Event><OutTradeNo>${id}</OutTradeNo><OpenId>wx-fixture</OpenId><Env>1</Env><WeChatPayInfo><MchOrderNo>wx-test-order</MchOrderNo></WeChatPayInfo><GoodsInfo><Quantity>1</Quantity><ProductId>cmd_050</ProductId><ActualPrice>50</ActualPrice><Attach>${id}</Attach></GoodsInfo></xml>`;
  assert.match(await (await push(msg.replace('cmd_050', 'other'))).text(), /<ErrCode>1/);
  assert.equal(calls.length, 0);
  order.status = 1;
  assert.match(await (await push(msg)).text(), /<ErrCode>1/);
  order.status = 2;
  for (let i = 0; i < 2; i++) assert.match(await (await push(msg)).text(), /<ErrCode>0/);
  assert.deepEqual(calls, ['/xpay/query_order', '/xpay/query_order']);
  order.status = 8;
  const refund = await push(
    JSON.stringify({
      Event: 'xpay_refund_notify',
      MchOrderId: id,
      OpenId: 'wx-fixture',
      RetCode: 0,
      WxOrderId: 'wx-test-order',
    }),
  );
  assert.equal((await refund.json()).ErrCode, 0);
  assert.equal((await run('detail', { id })).order.status, 'refunded');
});
test('xpay: scheduled recovery works without client callback and never accepts a real environment', async (t) => {
  const { create, bridge, run, rows } = await sandbox(t);
  const {
    order: { id },
  } = await create();
  await reconcileXpay(bridge);
  assert.equal((await run('orders')).orders[0].status, 'tested');
  assert.equal(rows.has('xpay:test:queue:' + id), false);
  delete bridge.env.WX_XPAY_SANDBOX_APP_KEY;
  await create({}, 503);
});

test('xpay: five live product IDs are isolated from all test orders', async (t) => {
  for (const [cents, live, testId] of [
    [50, 'dj0', 'cmd_050'],
    [100, 'dj1', 'cmd_100'],
    [200, 'dj2', 'cmd_200'],
    [300, 'dj3', 'cmd_300'],
    [500, 'dj5', 'cmd_500'],
  ]) {
    assert.equal(productFor(cents, 0), live);
    assert.equal(productFor(cents, 1), testId);
  }
  assert.throws(() => productFor(50, undefined));
  assert.throws(() => productFor(400, 0));
  const { create, run, input } = await sandbox(t);
  const quote = await run('quote', input);
  assert.equal(quote.catalogProductId, 'dj0');
  assert.equal(quote.sandboxProductId, 'cmd_050');
  const { payData } = await create({ productId: 'dj0' });
  assert.equal(JSON.parse(payData.signData).productId, quote.sandboxProductId);
});

test('live: exact signature and selection, one charge intent and one 24h task, refund revokes a synced ticket', async (t) => {
  const { run, create, input, order, rows, get, push, calls } = await sandbox(t, true);
  const quote = await run('quote', input);
  assert.equal(quote.live, true);
  assert.equal(quote.sandbox, false);
  await run('sandbox-order', { ...input, env: 1 }, 503);
  await create({ env: 1 }, 400);
  await create({ expectedCents: 100 }, 409);
  await create({ loginCode: 'switch' }, 401);
  const attempts = await Promise.all([create(), create()]);
  assert.equal(attempts.filter((r) => !!r.payData).length, 1);
  const {
    order: { id },
    payData: p,
  } = attempts.find((r) => r.payData);
  assert.ok(attempts.every((r) => r.order.id === id));
  assert.match(id, /^XP[a-f0-9]{30}$/);
  assert.deepEqual(JSON.parse(p.signData), {
    offerId: '1450779993',
    buyQuantity: 1,
    env: 0,
    currencyType: 'CNY',
    productId: 'dj0',
    goodsPrice: 50,
    outTradeNo: id,
    attach: id,
  });
  assert.equal(p.paySig, mac('fake-live-key', 'requestVirtualPayment&' + p.signData));
  assert.equal(p.signature, mac('session-fixture', p.signData));
  await run('task', { orderId: id, fileIds: [0] }, 403);
  const msg = {
    Event: 'xpay_goods_deliver_notify',
    OpenId: 'wx-fixture',
    OutTradeNo: id,
    Env: 0,
    WeChatPayInfo: { MchOrderNo: order.wx_order_id },
    GoodsInfo: { Quantity: 1, ProductId: 'dj0', ActualPrice: 50, Attach: id },
  };
  const notify = async (change = {}) =>
    (await (await push(JSON.stringify({ ...msg, ...change }))).json()).ErrCode;
  assert.equal(await notify({ Env: 1 }), 1);
  assert.equal(calls.length, 0);
  order.status = 1;
  assert.equal(await notify(), 1);
  assert.equal((await run('tasks')).list.length, 0);
  order.status = 2;
  assert.equal(await notify(), 0);
  assert.equal(await notify(), 0);
  const paid = (await run('detail', { id })).order;
  assert.equal(paid.retryUntil, order.paid_time * 1000 + 86400000);
  assert.equal(paid.status, 'paid');
  assert.equal((await create()).existing, true);
  const tasks = (await run('tasks')).list;
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].id, paid.taskId);
  const purchased = await run('files', { orderId: id, page: 1 });
  assert.deepEqual(
    purchased.files.map((f) => f.path),
    [files[0].path],
  );
  await run('task', { orderId: id, fileIds: [1] }, 400);
  await run('regenerate', { id: paid.taskId });
  const pair = await run('pair');
  await run('sync', { id: paid.taskId, code: pair.code });
  const { task, files: list } = await run('poll', pair);
  assert.equal(prepareTask(task, list, origin).entries.length, 1);
  assert.equal(task.expiresAt, paid.retryUntil);
  assert.equal((await get(task, files[1])).status, 403);
  assert.equal((await get(task, files[0])).status, 302);
  assert.ok(!rows.has('order:' + id));
  assert.doesNotMatch(JSON.stringify((await run('orders')).orders), /openid|fixture|session_key|snapshot/);
  order.status = 8;
  assert.equal(
    await notify({ Event: 'xpay_refund_notify', RetCode: 0, MchOrderId: id, WxOrderId: order.wx_order_id }),
    0,
  );
  assert.equal((await get(task, files[0])).status, 410);
  assert.equal((await run('tasks')).list.length, 0);
  await run('files', { orderId: id, page: 1 }, 403);
  assert.equal((await run('detail', { id })).order.status, 'refunded');
});
test('live: no entitlement on mismatched provider details or owner, even if client claims success', async (t) => {
  const { run, create, order, rows } = await sandbox(t, true);
  const {
    order: { id },
  } = await create();
  for (const bad of [
    { env_type: 2 },
    { order_type: 1 },
    { order_id: 'forged' },
    { paid_fee: 49 },
    { order_fee: 1 },
    { openid: 'wrong' },
    { paid_time: 1 },
    { wx_order_id: '' },
  ]) {
    const original = { ...order };
    Object.assign(order, bad);
    await run('detail', { id, status: 'paid' }, 502);
    for (const key of Object.keys(bad)) delete order[key];
    Object.assign(order, original);
  }
  assert.equal((await run('tasks')).list.length, 0);
  rows.get('mini:session:' + hash(token)).owner = 'another';
  await run('detail', { id }, 404);
  await run('files', { orderId: id, page: 1 }, 404);
  assert.equal((await run('orders')).orders.length, 0);
});
test('live: recovery without callback, switching off checkout preserves purchases, partial refunds block downloads', async (t) => {
  const { run, create, bridge, order, calls } = await sandbox(t, true);
  const {
    order: { id },
  } = await create({ fileIds: [1, 0], expectedCents: 100 });
  order.order_fee = order.paid_fee = 100;
  bridge.env.WX_XPAY_LIVE_ENABLED = 'false';
  await create({}, 503);
  await reconcileXpay(bridge);
  await reconcileXpay(bridge);
  assert.equal(calls.filter((x) => x.endsWith('provide_goods')).length, 1);
  assert.equal((await run('tasks')).list.length, 1);
  const sub = await run('task', { orderId: id, fileIds: [1] });
  const pair = await run('pair');
  await run('sync', { id: sub.id, code: pair.code });
  assert.deepEqual(
    (await run('poll', pair)).files.map((f) => f.path),
    [files[1].path],
  );
  order.left_fee = 70;
  await reconcileXpay(bridge);
  assert.equal((await run('tasks')).list.length, 0);
});
test('live: platform transaction cannot fund two selections and expiry never extends', async (t) => {
  const { run, create, rows } = await sandbox(t, true);
  const {
    order: { id },
  } = await create();
  const paid = (await run('detail', { id })).order;
  const other = await create({ fileIds: [1] });
  await run('detail', { id: other.order.id }, 409);
  const record = rows.get('xpay:live:order:' + id);
  record.retryUntil = Date.now() - 1;
  await run('files', { orderId: id, page: 1 }, 403);
  await run('regenerate', { id: paid.taskId }, 403);
  assert.equal((await run('tasks')).list.length, 0);
});

async function checkout(t, version = 'trial') {
  const ctx = await sandbox(t, true);
  const { bridge } = ctx;
  bridge.env.WX_XPAY_WEB_VERSION = version;
  bridge.env.TOOLS_PAYMENT_ENABLED = 'false';
  bridge.env.TOOLS_PAYMENT_MOBILE_ENABLED = 'false';
  // No dependency on an Alipay signing key or a running Alipay merchant account.
  delete bridge.env.ALIPAY_PRIVATE_KEY;
  const original = bridge.agent;
  bridge.agent = async (m) =>
    m.action === 'inventory' ? { ...(await original(m)), size: 201 } : original(m);
  bridge.agentOnline = () => true;
  let cookie = '';
  async function send(route, data = {}, status = 200, headers = {}) {
    const r = await bridge.fetch(
      new Request(origin + '/api/tools/' + route, {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie, ...headers },
        body: JSON.stringify(data),
      }),
    );
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    const result = await r.json();
    assert.equal(r.status, status, route + ' ' + result.message);
    return result;
  }
  await send('payments/session');
  await send('downloads/import', { link: 'https://pan.baidu.com/s/1AbCd', code: 'tEsT' });
  const { quote } = await send('payments/quote', {
    path: root,
    rules: [
      { path: root, selected: false },
      { path: files[1].path, selected: true },
    ],
  });
  assert.equal(quote.priceCents, 50);
  const input = { version, quoteId: quote.id, expectedCents: 50 };
  const code = (extra = {}, status = 200, headers) =>
    send('mini/web-code', { ...input, ...extra }, status, headers);
  const web = (scene, status = 200, headers) => send('mini/web-status', { scene }, status, headers);
  const submit = (qr, extra = {}, status = 200) =>
    ctx.run(
      'web-order',
      { scene: qr.scene, number: qr.number, loginCode: 'fresh', expectedCents: 50, env: 0, ...extra },
      status,
    );
  return { ...ctx, send, code, web, submit };
}
test('web checkout: retiring Alipay blocks both cashiers without disabling WeChat quotes', async (t) => {
  const { bridge, send } = await checkout(t);
  // Even when old merchant credentials remain provisioned.
  bridge.env.ALIPAY_PRIVATE_KEY = 'fixture';
  const base = origin + '/api/tools/payments/';
  const config = await (await bridge.fetch(new Request(base + 'config'))).json();
  assert.equal(config.enabled, false);
  assert.equal(config.mobileMode, 'disabled');
  assert.equal(config.wechat, 'trial');
  assert.match(config.message, /异号工具箱/);
  for (const mobile of [false, true]) await send('payments/order', { mobile }, 503);
  assert.equal((await bridge.fetch(new Request(base + 'checkout'))).status, 503);
});
test('web checkout: immutable quote, first scanner and original browser only, automatic delivery, revocation', async (t) => {
  const { send, code, web, submit, run, rows, get, order } = await checkout(t);
  const other = sandboxBuyer().cookie;
  function sandboxBuyer() {
    const cookie = '__Host-tool-buyer=' + 'c'.repeat(64);
    rows.set('buyer:' + hash('c'.repeat(64)), { roots: [root], orders: [], until: Date.now() + 10000 });
    return { cookie };
  }
  await code({}, 403, { Origin: 'https://other.example' });
  await code({}, 409, { Cookie: other });
  await code({ expectedCents: 1 }, 409);
  await code({ version: 'release' }, 409);
  const qr = await code(),
    { scene } = qr;
  assert.match(qr.number, /^[0-9]{6}$/);
  assert.match(qr.image, /^data:image\/jpeg;base64,/);
  await web(scene, 403, { Cookie: other });
  await web(scene, 401, { Cookie: '' });
  assert.equal((await web(scene)).status, 'waiting');
  await submit(qr, {}, 403);
  const review = await run('web-review', { scene });
  assert.deepEqual(review.files, [{ name: 'dir/b.txt', size: 101 }]);
  assert.equal(review.number, qr.number);
  assert.equal((await web(scene)).status, 'scanned');
  const alt = 'b'.repeat(64);
  rows.set('mini:session:' + hash(alt), { owner: 'other', until: Date.now() + 60000 });
  await run('web-review', { scene }, 403, alt);
  await submit(qr, { loginCode: 'switch' }, 401);
  await submit(qr, { env: 1 }, 409);
  await submit(qr, { expectedCents: 1 }, 409);
  const result = await submit(qr, { files: [files[0]], productId: 'dj5' });
  assert.equal(JSON.parse(result.payData.signData).productId, 'dj0');
  await submit(qr, {}, 409);
  await send('mini/web-cancel', { scene }, 409);
  const pending = await web(scene);
  assert.equal(pending.status, 'pending');
  assert.ok(!pending.task);
  rows.get('mini:checkout:' + scene).nextCheck = 0;
  await web(scene);
  const ready = await web(scene);
  assert.equal(ready.status, 'paid');
  assert.equal(ready.order.id, result.order.id);
  assert.equal(ready.files[0].path, files[1].path);
  assert.equal(prepareTask(ready.task, ready.files, origin).entries.length, 1);
  assert.equal((await web(scene)).task.token, ready.task.token);
  await web(scene, 403, { Cookie: other });
  assert.equal((await get(ready.task, files[0])).status, 403);
  assert.equal((await get(ready.task, files[1])).status, 302);
  assert.equal((await run('tasks')).list.length, 1);
  order.status = 8;
  await run('detail', { id: ready.order.id });
  await web(scene, 410);
  assert.equal((await get(ready.task, files[1])).status, 410);
});
test('web checkout: expiry and cancellation prevent late payment, no automatic access on scan of owned files', async (t) => {
  const { send, code, web, submit, run, rows, bridge } = await checkout(t, 'release');
  const review = (qr) => run('web-review', { scene: qr.scene });
  await code({ version: 'trial' }, 409);
  const a = await code();
  await review(a);
  await send('mini/web-cancel', { scene: a.scene });
  await submit(a, {}, 410);
  await web(a.scene, 410);
  const b = await code();
  await review(b);
  rows.get('mini:checkout:' + b.scene).until = Date.now() - 1;
  await submit(b, {}, 410);
  const c = await code();
  await review(c);
  const attempts = await Promise.all([submit(c).catch(() => null), submit(c).catch(() => null)]);
  assert.equal(attempts.filter((r) => r?.payData).length, 1);
  await reconcileXpay(bridge);
  const d = await code();
  await review(d);
  assert.equal((await web(d.scene)).status, 'scanned');
  const reuse = await submit(d);
  assert.equal(reuse.existing, true);
  assert.ok(!reuse.payData);
  assert.equal((await web(d.scene)).status, 'pending');
  assert.equal((await web(d.scene)).status, 'paid');
  bridge.env.WX_XPAY_WEB_VERSION = 'off';
  await code({}, 409);
  assert.equal((await web(c.scene)).status, 'paid');
});

function largeInventory(bridge, count, long = false) {
  const old = bridge.agent;
  const files = Array.from({ length: count }, (_, i) => {
    const name = String(i).padStart(5, '0') + (long ? '中文'.repeat(90) : '') + '.txt';
    return { path: root + '/' + name, name, size: 100 };
  });
  let active = 0;
  bridge.agent = async (m) => {
    if (m.action === 'inventory')
      return {
        path: root,
        firstPath: files[0].path,
        snapshot: 'b'.repeat(64),
        size: 100 * count,
        fileCount: count,
      };
    if (m.action === 'bundle-files') {
      assert.ok(++active <= 2);
      await Promise.resolve();
      active--;
      return { path: root, page: m.page, total: count, files: files.slice((m.page - 1) * 100, m.page * 100) };
    }
    if (m.action === 'bundle-link') {
      assert.equal(m.snapshot, 'b'.repeat(64));
      return { url: 'https://d.baidu.com/download' };
    }
    return old(m);
  };
  return files;
}

test('50,000 files: one website quote, paged phone review, one purchase, complete CMD and scoped re-sync', async (t) => {
  const { send, code, web, submit, run, bridge, rows, order } = await checkout(t);
  const files = largeInventory(bridge, 50000);
  const { quote } = await send('payments/quote', { path: root, rules: [{ path: root, selected: true }] });
  assert.equal(quote.fileCount, 50000);
  assert.equal(quote.priceCents, 100);
  const qr = await code({ quoteId: quote.id, expectedCents: 100 });
  const { scene } = qr;
  assert.equal(rows.get('mini:checkout:' + scene).selection.ref.id, quote.id);
  await run('web-review', { scene }, 409);
  const first = await run('web-review', { scene, page: 1 });
  assert.equal(first.files.length, 100);
  assert.equal(first.pages, 500);
  assert.equal((await run('web-review', { scene, page: 500 })).files.at(-1).name, files.at(-1).name);
  await run('web-review', { scene, page: 501 }, 400);
  const {
    order: { id },
  } = await submit(qr, { expectedCents: 100 });
  await submit(qr, { expectedCents: 100 }, 409);
  order.order_fee = order.paid_fee = 100;
  await run('detail', { id });
  const receipt = await web(scene);
  assert.equal(receipt.manifestPages, 500);
  assert.equal(receipt.fileCount, 50000);
  assert.equal(receipt.files, undefined);
  assert.equal(rows.get('xpay:live:manifest:' + id).ref.id, quote.id);
  const { task } = receipt;
  await send('mini/manifest', { token: task.token, page: 501 }, 400);
  await send('mini/manifest', { token: 'e'.repeat(64), page: 1 }, 410);
  await send('mini/manifest', { token: task.token, page: 1 }, 403, { Origin: 'https://other.example' });
  let requests = 0;
  const remote = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/tools/mini/manifest');
    requests++;
    return bridge.fetch(
      new Request(origin + url, { ...options, headers: { ...options.headers, Origin: origin } }),
    );
  };
  let all;
  try {
    all = await collectFiles(receipt, () => {});
  } finally {
    globalThis.fetch = remote;
  }
  assert.equal(requests, 42);
  assert.equal(all.length, 50000);
  const prepared = prepareTask(task, all, origin);
  assert.equal(prepared.entries.length, 50000);
  const encoded = windowsTask(prepared).split('DOWNLOAD_TASK_DATA:\r\n').at(-1).trim();
  const cmd = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  assert.equal(cmd.entries.length, 50000);
  const last = new URL(cmd.entries.at(-1).url);
  assert.equal(last.searchParams.get('page'), '500');
  assert.equal((await bridge.fetch(new Request(last))).status, 302);
  last.searchParams.set('page', '1');
  assert.equal((await bridge.fetch(new Request(last))).status, 403);
  const list = await run('tasks');
  assert.equal(list.list.length, 1);
  assert.equal(list.list[0].files.length, 10);
  assert.equal(list.list[0].fileCount, 50000);
  const regenerated = await run('regenerate', { id: list.list[0].id });
  assert.equal(regenerated.expiresAt, task.expiresAt);
  const sub = await run('task', { orderId: id, fileIds: [49999, 0] });
  const pair = await run('pair');
  await run('sync', { id: sub.id, code: pair.code });
  const subset = await run('poll', pair);
  assert.deepEqual(
    subset.files.map((f) => f.path),
    [files[0].path, files[49999].path],
  );
  const unauthorized = new URL(prepareTask(subset.task, subset.files, origin).entries[0].url);
  unauthorized.searchParams.set('path', files[1].path);
  assert.equal((await bridge.fetch(new Request(unauthorized))).status, 403);
  for (const [key, value] of rows) assert.ok(Buffer.byteLength(JSON.stringify(value)) < 64000, key);
  order.status = 8;
  await run('detail', { id });
  await send('mini/manifest', { token: task.token, page: 1 }, 403);
  assert.equal((await bridge.fetch(new Request(cmd.entries[0].url))).status, 410);
});

test('direct mini purchase: 50,000 indices, authoritative pricing, bounded list and single-use desktop receipt', async (t) => {
  const { bridge, run, order, rows } = await sandbox(t, true);
  const files = largeInventory(bridge, 50000);
  const { shareId } = await run('import', { link: 'https://pan.baidu.com/s/1AbCd', code: 'tEsT' });
  const first = await run('files', { shareId, page: 1, batch: true });
  assert.equal(first.nextPage, 9);
  assert.equal(first.files.length, 800);
  const fileIds = files.map((_, i) => i);
  await run('quote', { shareId, fileIds: [...fileIds, 50000] }, 400);
  await run('quote', { shareId, fileIds: [0, 50000] }, 400);
  await run('quote', { shareId, fileIds: [0, 0] }, 400);
  const data = { shareId, fileIds, loginCode: 'fresh-login', env: 0, expectedCents: 100 };
  const quote = await run('quote', { shareId, fileIds });
  assert.equal(quote.fileCount, 50000);
  assert.equal(quote.amountCents, 100);
  await run('live-order', { ...data, expectedCents: 50 }, 409);
  const {
    order: { id },
  } = await run('live-order', data);
  const second = await run('live-order', { ...data, fileIds: fileIds.reverse() });
  assert.equal(second.existing, true);
  assert.equal(second.order.id, id);
  order.order_fee = order.paid_fee = 100;
  const paid = (await run('detail', { id })).order;
  const page = await run('files', { orderId: id, page: 500, batch: true });
  assert.equal(page.files.at(-1).name, files.at(-1).name);
  const pair = await run('pair');
  await run('sync', { id: paid.taskId, code: pair.code });
  const result = await run('poll', pair);
  assert.equal(result.manifestPages, 500);
  assert.equal(result.fileCount, 50000);
  await run('poll', pair, 410);
  for (const [key, value] of rows) assert.ok(Buffer.byteLength(JSON.stringify(value)) < 64000, key);
});

test('long paths split early; a missing selection page prevents checkout before a charge', async (t) => {
  const { bridge, send, run, submit, code, rows } = await checkout(t);
  largeInventory(bridge, 301, true);
  const { quote } = await send('payments/quote', { path: root, rules: [{ path: root, selected: true }] });
  const qr = await code({ quoteId: quote.id, expectedCents: 100 });
  const first = await run('web-review', { scene: qr.scene, page: 1 });
  assert.ok(first.pages > 4);
  assert.ok(first.files.length < 100);
  rows.delete('selection:' + quote.id + ':2');
  await submit(qr, { expectedCents: 100 }, 410);
  assert.equal((await run('orders')).orders.length, 0);
});
