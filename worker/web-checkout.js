import {
  webVersion,
  checkoutImage,
  createXpay,
  paidSelection,
  productFor,
  xpayDetail,
} from './mini-xpay.js';
import { filePackage, sharePrice } from './tool-packages.js';
import { issueDownloadTask } from './download-tasks.js';

// The scene is only an invitation. Browser ownership comes from its HttpOnly buyer
// cookie and mobile ownership from the first authenticated scanner, not the scene.
const key = (scene) => 'mini:checkout:' + scene;
const check = (ok, message = '扫码信息无效。', status = 400) => {
  if (!ok) throw Object.assign(Error(message), { status });
};
const current = (row) => row?.until > Date.now();
const expiry = '本次扫码已过期，请回电脑重新核价。';
const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

async function start(bridge, buyer, body) {
  const {
    env,
    ctx: { storage },
  } = bridge;
  const version = webVersion(env);
  check(version && version === body.version, '扫码版本已更改，请刷新网页。', 409);
  check(typeof body.quoteId === 'string' && /^[a-f0-9-]{36}$/.test(body.quoteId));
  const q = await storage.get('quote:' + body.quoteId);
  check(
    current(q) && q.buyer === buyer.key && q.kind === 'selection' && buyer.roots.includes(q.path),
    '报价已过期，请重新核价。',
    409,
  );
  check(
    q.fileCount > 0 && q.fileCount <= 300 && q.pages <= 300,
    '微信单次最多购买 300 个文件，请分批勾选。',
    413,
  );
  check(await bridge.allow('web:qr:' + buyer.key, 30), '生成次数过多，请稍后重试。', 429);
  const files = [];
  for (let i = 1; i <= q.pages; i++) {
    const part = await storage.get('selection:' + q.manifest + ':' + i);
    check(current(part) && part.files?.length, expiry, 410);
    for (const file of part.files) files.push({ ...file, id: file.path });
  }
  const size = files.reduce((n, f) => n + f.size, 0);
  const amountCents = files.length === 1 ? filePackage.priceCents : sharePrice(size);
  check(
    files.length === q.fileCount &&
      size === q.size &&
      amountCents === q.amountCents &&
      body.expectedCents === amountCents,
    '清单或金额已变化，请重新核价。',
    409,
  );
  const selection = { path: q.path, snapshot: q.snapshot, name: q.name, files };
  check(bytes(selection) <= 47000, '所选文件路径过长，请分批勾选。', 413);
  const scene = crypto.randomUUID().replaceAll('-', '');
  const image = await checkoutImage(bridge, scene);
  const until = Date.now() + 300000;
  const number = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  const quote = {
    amountCents,
    size,
    fileCount: files.length,
    catalogProductId: productFor(amountCents, 0),
    live: true,
  };
  await storage.put(key(scene), { buyer: buyer.key, selection, number, quote, version, until });
  return { scene, image, number, until, quote };
}
async function load(tx, scene) {
  check(typeof scene === 'string' && /^[a-f0-9]{32}$/.test(scene));
  const row = await tx.get(key(scene));
  check(current(row), expiry, 410);
  return row;
}
export async function mobileCheckout(bridge, owner, action, body, authenticate) {
  const {
    ctx: { storage },
    env,
  } = bridge;
  const { scene } = body;
  const row = await storage.transaction(async (tx) => {
    const record = await load(tx, scene);
    check(!record.owner || record.owner === owner, '这次扫码已绑定其他微信账号，请在电脑重新生成。', 403);
    if (!record.owner) {
      check(action === 'web-review', '请先扫码核对文件。', 403);
      record.owner = owner;
      await tx.put(key(scene), record);
    }
    return record;
  });
  const { selection, quote, number, until, orderId } = row;
  if (action === 'web-review') {
    return {
      quote,
      number,
      until,
      orderId,
      files: selection.files.map((f) => ({ name: f.path.slice(selection.path.length + 1), size: f.size })),
    };
  }
  check(
    webVersion(env) === row.version &&
      body.env === 0 &&
      body.expectedCents === quote.amountCents &&
      body.number === number,
    '支付信息已变化，请回电脑重新扫码。',
    409,
  );
  check(!orderId, '已提交订单，请到「我的订单」核对。', 409);
  check(await bridge.allow('xpay:live:create:' + owner, 20), '下单频繁，请稍后再试。', 429);
  const identity = await authenticate();
  const probe = await bridge.agent({
    action: 'bundle-link',
    path: selection.path,
    snapshot: selection.snapshot,
    filePath: selection.files[0].path,
  });
  bridge.payments().safeDownload(probe.url);
  // Never bind on scan alone, even if the account already owns these files.
  return createXpay(bridge, owner, identity, quote, selection, async (tx, order) => {
    const latest = await load(tx, scene);
    check(latest.owner === owner && !latest.orderId, '请勿重复提交。', 409);
    latest.orderId = order.id;
    latest.verifyPurchase = order.status === 'paid';
    latest.until = Date.now() + 20 * 60000;
    latest.nextCheck = Date.now() + 10000;
    await tx.put(key(scene), latest);
  });
}
export async function desktopCheckout(bridge, request, action, body) {
  const pay = bridge.payments(),
    storage = bridge.ctx.storage;
  check(new URL(request.url).origin === pay.cfg.origin, '来源验证失败。', 403);
  const buyer = await pay.buyer(request);
  if (action === 'web-code') return start(bridge, buyer, body);
  const { scene } = body;
  const state = await storage.transaction(async (tx) => {
    const row = await load(tx, scene);
    check(row.buyer === buyer.key, '请在发起扫码的浏览器继续。', 403);
    if (action === 'web-cancel') {
      check(!row.orderId, '手机已提交订单，请先核对支付结果。', 409);
      await tx.delete(key(scene));
      return { status: 'cancelled' };
    }
    const summary = { number: row.number, quote: row.quote, until: row.until };
    if (!row.orderId) return { ...summary, status: row.owner ? 'scanned' : 'waiting' };
    const order = await tx.get('xpay:live:order:' + row.orderId);
    check(current(order) && order.owner === row.owner, '订单不存在。', 404);
    if (order.status === 'pending') {
      check(order.expiresAt > Date.now(), '付款等待已结束，若已扣款请在小程序查看订单。', 410);
      if (row.nextCheck <= Date.now()) {
        row.nextCheck = Date.now() + 15000;
        await tx.put(key(scene), row);
        return { query: order.id, owner: row.owner };
      }
      return { ...summary, status: 'pending' };
    }
    check(order.status === 'paid', '订单已关闭或退款。', 410);
    // Revalidate an older purchase with WeChat before granting a new browser access.
    if (row.verifyPurchase) {
      if (row.checkingUntil > Date.now()) return { ...summary, status: 'pending' };
      row.checkingUntil = Date.now() + 15000;
      await tx.put(key(scene), row);
      return { query: row.orderId, owner: row.owner, verify: true };
    }
    const paid = await paidSelection(tx, row.owner, row.orderId);
    if (!row.ticket) {
      row.ticket = await issueDownloadTask(
        tx,
        { kind: 'xpay', owner: row.owner, order: paid.id, paths: paid.files.map((f) => f.path) },
        paid.retryUntil,
      );
      row.until = paid.retryUntil;
      await tx.put(key(scene), row);
    }
    return {
      status: 'paid',
      task: { ...row.ticket, path: paid.path, kind: 'share', endpoint: '/api/tools/downloads/file' },
      files: paid.files,
      name: paid.name,
      order: { id: paid.id, live: true, retryUntil: paid.retryUntil },
    };
  });
  if (!state.query) return state;
  // Poll the local ledger. Only the leased poll performs provider recovery, never grants on its own.
  try {
    const result = await xpayDetail(bridge, state.owner, state.query);
    if (state.verify && result.order.status === 'paid') {
      await storage.transaction(async (tx) => {
        const latest = await load(tx, scene);
        if (latest.orderId === state.query && latest.owner === state.owner) {
          latest.verifyPurchase = false;
          await tx.put(key(scene), latest);
        }
      });
    }
  } catch {
    /* push or next poll will retry */
  }
  return { status: 'pending' };
}
