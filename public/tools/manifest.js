// The one-time scan receipt carries a scoped ticket, not the full file list.
export async function collectFiles(receipt, progress, signal) {
  const { manifestPages, fileCount, task } = receipt;
  if (manifestPages === undefined) return receipt.files;
  const invalid = () => Error('清单不完整，请重新同步下载任务。');
  if (
    !Number.isInteger(fileCount) ||
    fileCount < 1 ||
    fileCount > 50000 ||
    !Number.isInteger(manifestPages) ||
    manifestPages < 1 ||
    manifestPages > fileCount ||
    manifestPages * 100 < fileCount ||
    !/^[a-f0-9]{64}$/.test(task?.token)
  )
    throw invalid();
  const files = [];
  for (let page = 1; page <= manifestPages; ) {
    signal?.throwIfAborted();
    progress('正在读取下载清单：' + files.length + ' / ' + fileCount);
    let data;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const timeout = AbortSignal.timeout(25000);
        const response = await fetch('/api/tools/mini/manifest', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: task.token, page }),
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        const body = await response.json();
        if (!response.ok)
          throw Object.assign(Error(body.message || '清单读取失败。'), { status: response.status });
        data = body;
        break;
      } catch (error) {
        if (signal?.aborted || attempt === 3 || error.status < 500) throw error;
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
      }
    }
    if (
      data.first !== page ||
      data.pages !== manifestPages ||
      data.total !== fileCount ||
      !Array.isArray(data.parts) ||
      !data.parts.length ||
      data.parts.length > 12 ||
      page + data.parts.length - 1 > manifestPages
    )
      throw invalid();
    for (const part of data.parts) {
      if (!Array.isArray(part) || !part.length || part.length > 100) throw invalid();
      for (const file of part) files.push({ ...file, page });
      page++;
    }
    if (files.length > fileCount) throw invalid();
  }
  if (files.length !== fileCount) throw invalid();
  return files;
}
