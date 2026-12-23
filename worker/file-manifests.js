// Immutable, server-created pages. References are never taken from request bodies.
// Website quotes and WeChat orders share the same storage format.
export const maxFiles = 50000;
const encoder = new TextEncoder();
const invalid = () => Object.assign(Error('文件清单不完整或已失效，请重新核对。'), { status: 410 });
const key = (ref, page) => 'selection:' + ref.id + ':' + page;
export function validRef(ref, count) {
  return (
    !!ref &&
    typeof ref.id === 'string' &&
    /^[a-f0-9-]{36}$/.test(ref.id) &&
    Number.isInteger(count) &&
    count > 0 &&
    count <= maxFiles &&
    ref.count === count &&
    Number.isInteger(ref.pages) &&
    ref.pages >= Math.ceil(count / 100) &&
    ref.pages <= count
  );
}
export async function writeManifest(storage, files, until, id = crypto.randomUUID()) {
  if (!files.length || files.length > maxFiles) throw invalid();
  const ref = { id, pages: 0, count: files.length };
  let batch = [],
    chunk = [],
    bytes = 0;
  function flush() {
    batch.push(storage.put(key(ref, ++ref.pages), { files: chunk, until }));
    chunk = [];
    bytes = 0;
  }
  for (const file of files) {
    const entry = { path: file.path, name: file.name, size: file.size };
    const length = encoder.encode(JSON.stringify(entry)).length;
    if (length > 60000) throw invalid();
    if (chunk.length && (chunk.length === 100 || bytes + length > 60000)) flush();
    if (batch.length === 12) {
      await Promise.all(batch);
      batch = [];
    }
    chunk.push(entry);
    bytes += length;
  }
  flush();
  await Promise.all(batch);
  return ref;
}
export async function manifestPage(storage, ref, page) {
  if (!validRef(ref, ref?.count) || !Number.isInteger(page) || page < 1 || page > ref.pages)
    throw Object.assign(Error('清单页码无效。'), { status: 400 });
  const part = await storage.get(key(ref, page));
  if (
    !(part?.until > Date.now()) ||
    !Array.isArray(part.files) ||
    !part.files.length ||
    part.files.length > 100
  )
    throw invalid();
  return part.files;
}
export async function pageBatch(first, last, read) {
  return Promise.all(Array.from({ length: last - first + 1 }, (_, i) => read(first + i)));
}
// Check every page before allowing a charge. Only retain paths for duplicate protection.
export async function inspectManifest(storage, ref, root) {
  const paths = new Set();
  let size = 0;
  for (let p = 1; p <= ref.pages; p += 12) {
    const parts = await pageBatch(p, Math.min(ref.pages, p + 11), (n) => manifestPage(storage, ref, n));
    for (const files of parts)
      for (const file of files) {
        if (
          !file.path?.startsWith(root + '/') ||
          paths.has(file.path) ||
          !Number.isSafeInteger(file.size) ||
          file.size < 0
        )
          throw invalid();
        paths.add(file.path);
        size += file.size;
      }
  }
  if (paths.size !== ref.count || !Number.isSafeInteger(size)) throw invalid();
  return { paths: Array.from(paths), size };
}
export async function grantAllows(storage, grant, path, page) {
  if (!grant.ref) return !grant.paths || grant.paths.includes(path);
  const n = page === null && grant.ref.pages === 1 ? 1 : Number(page);
  if (!Number.isInteger(n) || n < 1 || n > grant.ref.pages) return false;
  return (await manifestPage(storage, grant.ref, n)).some((file) => file.path === path);
}
export async function taskContents(storage, ref) {
  if (ref.pages === 1) return { files: await manifestPage(storage, ref, 1) };
  return { manifestPages: ref.pages, fileCount: ref.count };
}
