import { put } from "@vercel/blob/client";
import type { Album } from "./model";
export async function api(body?: object) {
  const r = await fetch("/api", {
    method: body ? "POST" : "GET",
    headers: { "X-Lumen": "1" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status });
  return data;
}
export async function send(
  file: File,
  original = false,
  members: string[] = [],
): Promise<Album> {
  if (file.size > 33554432) throw Error("每张照片最多 32 MB");
  const { path, mock, token } = await api({
    op: "ticket",
    type: file.type,
    original,
  });
  if (mock) {
    const r = await fetch("/api?stage=" + encodeURIComponent(path), {
      method: "POST",
      body: file,
      headers: { "X-Lumen": "1" },
    });
    if (!r.ok) throw Error("上传失败");
  } else
    await put(path, file, { access: "private", token, contentType: file.type });
  for (let i = 0; ; i++) {
    try {
      return await api({
        op: "add",
        path,
        title: file.name.replace(/\.[^.]+$/, ""),
        members,
      });
    } catch (e) {
      if (
        i === 2 ||
        !(
          e instanceof Error &&
          "status" in e &&
          [409, 503].includes(Number(e.status))
        )
      )
        throw e;
      await new Promise((resolve) => setTimeout(resolve, 500 * (i + 1)));
    }
  }
}
export async function collage(ids: string[]) {
  const c = document.createElement("canvas");
  c.width = ids.length === 3 ? 3000 : 2400;
  c.height = ids.length === 3 ? 1500 : 3000;
  const ctx = c.getContext("2d")!,
    w = ids.length === 3 ? 1000 : 1200,
    h = 1500;
  ctx.fillStyle = "#faf8f3";
  ctx.fillRect(0, 0, c.width, c.height);
  for (const [i, id] of ids.entries()) {
    const bmp = await createImageBitmap(
      await (await fetch("/api?id=" + id)).blob(),
    );
    const z = Math.max((w - 12) / bmp.width, (h - 12) / bmp.height);
    const sw = (w - 12) / z,
      sh = (h - 12) / z;
    ctx.drawImage(
      bmp,
      (bmp.width - sw) / 2,
      (bmp.height - sh) / 2,
      sw,
      sh,
      ((i * w) % c.width) + 6,
      Math.floor((i * w) / c.width) * h + 6,
      w - 12,
      h - 12,
    );
    bmp.close();
  }
  return new File(
    [
      await new Promise<Blob>((ok, no) =>
        c.toBlob((b) => (b ? ok(b) : no()), "image/jpeg", 0.95),
      ),
    ],
    ids.length + " 宫格.jpg",
    { type: "image/jpeg" },
  );
}
