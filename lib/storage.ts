import { put, get, del, head, BlobNotFoundError } from "@vercel/blob";
import { empty, Problem, type Album } from "./model";
import { createHash } from "node:crypto";
export const mock =
  process.env.VERCEL_ENV === "preview" ||
  (!process.env.VERCEL && process.env.LUMEN_MOCK === "1");
const key = "lumen/gallery/index.json";
const memory = new Map<string, Buffer>();
export const digest = (b: Buffer) =>
  createHash("sha256").update(b).digest("hex");
export async function read(path: string) {
  if (mock) {
    const b = memory.get(path);
    return b
      ? { stream: new Response(new Uint8Array(b)).body!, etag: digest(b) }
      : null;
  }
  const r = await get(path, { access: "private", useCache: false });
  return r?.statusCode === 200 ? { stream: r.stream, etag: r.blob.etag } : null;
}
export async function bytes(path: string) {
  const r = await read(path);
  if (!r) throw new Problem("文件未就绪", 404);
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}
export async function write(
  path: string,
  b: Buffer,
  type: string,
  etag?: string,
) {
  if (mock) {
    if (memory.has(path) && (!etag || digest(memory.get(path)!) !== etag))
      throw new Problem("版本冲突", 409);
    memory.set(path, b);
    return;
  }
  await put(path, b, {
    access: "private",
    contentType: type,
    addRandomSuffix: false,
    allowOverwrite: !!etag,
    ifMatch: etag,
  });
}
export async function documentAt<T>(key: string, initial: T, forWrite = true) {
  // Capture the canonical origin ETag before reading. Compressed JSON responses can have a weak ETag.
  const metadata =
    mock || !forWrite
      ? null
      : await head(key).catch((e) => {
          if (e instanceof BlobNotFoundError) return null;
          throw e;
        });
  const r = await read(key);
  if (forWrite && !mock && Boolean(metadata) !== Boolean(r))
    throw new Problem("图库已更新，请重试", 409);
  const state: T = r ? await new Response(r.stream).json() : initial;
  return { state, etag: metadata?.etag ?? r?.etag };
}
export const load = (forWrite = true) =>
  documentAt<Album>(key, empty(), forWrite);
export async function save({ state, etag }: Awaited<ReturnType<typeof load>>) {
  state.revision++;
  try {
    await write(
      key,
      Buffer.from(JSON.stringify(state)),
      "application/json",
      etag,
    );
  } catch (e) {
    if ((await load()).state.revision >= state.revision)
      throw new Problem("另一设备已更新，请核对后重试", 409);
    throw e;
  }
}
export async function remove(paths: string[]) {
  if (!paths.length) return;
  if (mock) {
    for (const p of paths) memory.delete(p);
  } else await del(paths);
}
export async function clean() {
  const doc = await load();
  if (doc.state.pending.length) {
    await remove(doc.state.pending);
    doc.state.pending = [];
    await save(doc);
  }
}
