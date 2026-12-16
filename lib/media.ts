import type { Photo } from "./model";
export const url = (p: Photo, thumb = true) =>
  "/api?id=" + encodeURIComponent(p.id) + (thumb ? "&thumb" : "");
export const date = (t: string) =>
  new Date(t)
    .toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    .replaceAll("/", " . ");
export async function bitmap(p: Photo, thumb = false) {
  const r = await fetch(url(p, thumb));
  if (!r.ok) throw Error("无法加载照片");
  return createImageBitmap(await r.blob());
}
export function jpeg(canvas: HTMLCanvasElement, title: string) {
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b
          ? resolve(new File([b], title + ".jpg", { type: "image/jpeg" }))
          : reject(Error("导出失败，请缩小尺寸")),
      "image/jpeg",
      0.94,
    ),
  );
}
function click(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
export function saveFile(b: Blob, name: string) {
  const href = URL.createObjectURL(b);
  try {
    click(href, name);
  } finally {
    setTimeout(() => URL.revokeObjectURL(href), 15000);
  }
}
export async function download(items: Photo[]) {
  if (items.length === 1)
    return click(
      url(items[0], false) + "&download",
      items[0].path.split("/").pop()!,
    );
  const files: Record<string, Uint8Array> = {};
  for (const p of items) {
    const r = await fetch(url(p, false));
    if (!r.ok) throw Error("下载失败");
    files[p.path.split("/").pop()!] = new Uint8Array(await r.arrayBuffer());
  }
  const { zipSync } = await import("fflate");
  saveFile(
    new Blob([new Uint8Array(zipSync(files, { level: 0 }))]),
    "Lumen.zip",
  );
}
