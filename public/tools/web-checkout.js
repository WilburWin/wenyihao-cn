import { collectFiles } from './manifest.js';
const $ = (id) => document.getElementById(id);
const modal = $('wx-checkout'),
  image = $('wx-image'),
  message = $('wx-status'),
  close = $('wx-close');
const storageKey = 'tools:checkout:scene';
let current = null,
  timer,
  countdown,
  deliver;
function remember(scene) {
  try {
    if (scene) sessionStorage.setItem(storageKey, scene);
    else sessionStorage.removeItem(storageKey);
  } catch {}
}
async function post(action, body) {
  const r = await fetch('/api/tools/mini/web-' + action, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(Error(data.message || '微信服务暂时不可用。'), { status: r.status });
  return data;
}
function reset() {
  current?.reader?.abort();
  current = null;
  clearTimeout(timer);
  clearInterval(countdown);
  image.hidden = true;
  image.removeAttribute('src');
  $('wx-clock').textContent = '';
  $('wx-amount').textContent = '';
  $('wx-count').textContent = '';
  $('wx-number').textContent = '';
  close.disabled = false;
  close.textContent = '关闭';
}
function finish() {
  reset();
  remember('');
  modal.close();
}
function showTime(until, now) {
  clearInterval(countdown);
  const end = Date.now() + until - now;
  function tick() {
    const n = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    $('wx-clock').textContent = '有效时间 ' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
    if (!n) image.hidden = true;
  }
  tick();
  countdown = setInterval(tick, 1000);
}
function fail(text) {
  reset();
  remember('');
  message.textContent = text;
  if (!$('payment-checkout').hidden) $('retry-quote').hidden = false;
}
async function poll(flow) {
  if (current !== flow) return;
  try {
    const data = await post('status', { scene: flow.scene });
    if (current !== flow) return;
    if (data.status === 'paid') {
      flow.pending = true;
      image.hidden = true;
      clearInterval(countdown);
      $('wx-clock').textContent = '';
      close.textContent = '稍后在小程序查看';
      flow.reader = new AbortController();
      data.files = await collectFiles(data, text => {
        if (current === flow) message.textContent = '已付款。' + text;
      }, flow.reader.signal);
      if (current !== flow) return;
      deliver(data);
      finish();
      return;
    }
    if (data.number && !$('wx-number').textContent) {
      $('wx-number').textContent = '电脑编号 ' + data.number;
      $('wx-amount').textContent = '¥' + (data.quote.amountCents / 100).toFixed(2);
      $('wx-count').textContent = data.quote.fileCount + ' 个文件 · 24 小时下载权限';
      if (data.until) showTime(data.until, data.now);
    }
    if (data.status === 'pending') {
      flow.pending = true;
      image.hidden = true;
      clearInterval(countdown);
      $('wx-clock').textContent = '';
      close.textContent = '稍后在小程序查看';
      message.textContent = '已提交订单，正在等待微信确认。已扣款请勿重复支付。';
    } else if (data.status === 'scanned') {
      image.hidden = true;
      message.textContent = '已扫码。请核对手机上的电脑编号、文件与金额，确认后付款。';
    } else if (data.status === 'waiting') {
      message.textContent = image.hidden
        ? '扫码页面已刷新，请关闭后重新生成小程序码。'
        : '打开微信「扫一扫」，核对电脑编号后付款。';
    }
  } catch (error) {
    if (current !== flow) return;
    if ([400, 401, 403, 404, 410].includes(error.status))
      return fail(error.message + ' 已付款可在「异号工具箱」「下载任务」中扫码同步。');
    message.textContent = flow.reader ? '已付款，正在重新读取清单，请勿重复支付。' :
      '暂时无法确认，正在重试。若已付款，请勿重复支付。';
  }
  timer = setTimeout(() => poll(flow), document.hidden ? 5500 : 2400);
}
async function exit() {
  const flow = current;
  if (close.disabled) return;
  if (!flow || flow.pending) {
    finish();
    return;
  }
  close.disabled = true;
  try {
    await post('cancel', { scene: flow.scene });
    if (current === flow) finish();
  } catch (error) {
    if (current !== flow) return;
    if (error.status === 409) {
      flow.pending = true;
      message.textContent = error.message;
      close.textContent = '稍后在小程序查看';
    } else if (error.status === 410) finish();
    else {
      flow.pending = true;
      message.textContent = '未确认取消，请勿继续使用原扫码页。已付款可在小程序查单。';
      close.textContent = '关闭';
    }
  } finally {
    close.disabled = false;
  }
}
modal.addEventListener('cancel', (e) => {
  e.preventDefault();
  exit();
});
close.addEventListener('click', exit);
export function initWebCheckout(onTask) {
  deliver = onTask;
  let scene;
  try {
    scene = sessionStorage.getItem(storageKey);
  } catch {}
  if (!/^[a-f0-9]{32}$/.test(scene || '')) return;
  reset();
  current = { scene };
  message.textContent = '正在恢复本次微信支付…';
  modal.showModal();
  poll(current);
}
export async function openWebCheckout(quote, version) {
  if (modal.open) return;
  reset();
  close.disabled = true;
  $('wx-title').textContent=version==='trial'?'异号工具箱 · 体验版真实支付':'异号工具箱 · 微信扫码支付';
  const flow = (current = {});
  $('wx-amount').textContent = '¥' + (quote.priceCents / 100).toFixed(2);
  $('wx-count').textContent = quote.fileCount + ' 个文件 · 24 小时下载权限';
  message.textContent = '正在生成微信小程序码…';
  modal.showModal();
  try {
    const data = await post('code', { quoteId: quote.id, expectedCents: quote.priceCents, version });
    if (current !== flow) return;
    if (
      data.quote.amountCents !== quote.priceCents ||
      data.quote.fileCount !== quote.fileCount ||
      data.quote.size !== quote.size ||
      !/^data:image\/(jpeg|png);base64,/.test(data.image)
    )
      throw Error('扫码信息不一致，请重新核价。');
    flow.scene = data.scene;
    $('retry-quote').hidden = true;
    remember(flow.scene);
    $('wx-number').textContent = '电脑编号 ' + data.number;
    close.disabled = false;
    close.textContent = '取消本次扫码';
    image.src = data.image;
    image.hidden = false;
    showTime(data.until, data.now);
    message.textContent = '打开微信「扫一扫」，核对电脑编号后付款。';
    poll(flow);
  } catch (error) {
    fail(error.message + ' 关闭后可重新核价。');
  }
}
