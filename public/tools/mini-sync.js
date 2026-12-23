import { collectFiles } from './manifest.js';
import { prepareTask, saveTask } from './download-tasks.js?v=wxpages1';
const modal = document.querySelector('#mini-sync');
const message = modal.querySelector('#mini-message'),
  image = modal.querySelector('img'),
  action = modal.querySelector('#mini-action');
let controller;
async function post(method, body, signal) {
  const response = await fetch('/api/tools/mini/' + method, {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.message || '同步失败。');
  return data;
}
function reset() {
  controller?.abort();
  action.onclick = null;
  action.hidden = true;
  image.hidden = true;
  image.removeAttribute('src');
}
async function pair() {
  reset();
  controller = new AbortController();
  const { signal } = controller;
  message.textContent = '正在生成一次性二维码…';
  try {
    const { code, secret, image: src, until, now } = await post('pair', {}, signal);
    if (signal.aborted) return;
    const end = Date.now() + until - now;
    image.src = src;
    image.hidden = false;
    while (!signal.aborted && Date.now() < end) {
      message.textContent = `电脑编号 ${code.slice(-6)} · ${Math.ceil((end - Date.now()) / 1000)} 秒后过期`;
      await new Promise((resolve) => setTimeout(resolve, 2200));
      if (signal.aborted) return;
      const data = await post('poll', { code, secret }, signal);
      if (signal.aborted) return;
      if (data.waiting) continue;
      image.hidden = true;
      data.files = await collectFiles(data, text => { if (!signal.aborted) message.textContent = text; }, signal);
      if (signal.aborted) return;
      const ready = prepareTask(data.task, data.files, location.origin);
      message.textContent = `已收到 ${data.files.length} 个文件：${data.files[0].name}${data.files.length > 1 ? ' 等' : ''}。请确认来自你的手机，再保存任务。`;
      action.textContent = '保存 CMD 任务';
      action.hidden = false;
      action.onclick = () => {
        saveTask(ready);
        modal.close();
      };
      return;
    }
    throw Error('二维码已过期。');
  } catch (e) {
    if (signal.aborted) return;
    image.hidden = true;
    message.textContent = e.message || '连接失败，请重试。';
    action.textContent = '重新生成';
    action.hidden = false;
    action.onclick = pair;
  }
}
modal.addEventListener('close', reset);
document.querySelector('#mini-pair').addEventListener('click', () => {
  modal.showModal();
  pair();
});
