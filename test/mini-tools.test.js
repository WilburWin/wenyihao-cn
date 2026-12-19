import test from 'node:test';
import assert from 'node:assert/strict';
import { DownloadBridge } from '../worker/downloads.js';
import { createHash } from 'node:crypto';
import { prepareTask } from '../public/tools/download-tasks.js';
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
