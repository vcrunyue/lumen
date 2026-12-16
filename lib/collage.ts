import { fraction } from "./image-editor";
import { bitmap } from "./media";
import type { Photo } from "./model";
export type Slot = { photo: Photo; x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Layout = {
  ratio: string;
  template: string;
  gap: number;
  radius: number;
  color: string;
};
export const templates = (n: number) =>
  n === 2
    ? ["左右双拼", "上下双拼"]
    : n === 3
      ? ["横向三联", "左一右二", "胶片三格"]
      : n === 4
        ? ["四宫格", "左一右三", "四格竖条"]
        : ["自适应网格", "双列画册"];
export function geometry(n: number, l: Layout) {
  const r = fraction(l.ratio),
    width = Math.round(Math.min(3000, 3000 * r)),
    height = Math.round(width / r),
    g = l.gap;
  const cells: Rect[] = [];
  function add(x: number, y: number, w: number, h: number) {
    cells.push({
      x: g + x * (width - g),
      y: g + y * (height - g),
      w: w * (width - g) - g,
      h: h * (height - g) - g,
    });
  }
  if (l.template.startsWith("左一")) {
    add(0, 0, 0.58, 1);
    for (let i = 0; i < n - 1; i++) add(0.58, i / (n - 1), 0.42, 1 / (n - 1));
  } else {
    const cols = ["上下双拼", "胶片三格", "四格竖条"].includes(l.template)
      ? 1
      : ["左右双拼", "四宫格", "双列画册"].includes(l.template)
        ? 2
        : 3;
    const rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const y = Math.floor(i / cols),
        count = Math.min(cols, n - y * cols);
      add((i % cols) / count, y / rows, 1 / count, 1 / rows);
    }
  }
  return { width, height, cells };
}
export function paper(
  canvas: HTMLCanvasElement,
  n: number,
  l: Layout,
  scale = 1,
) {
  const { width, height, cells } = geometry(n, l);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = l.color;
  ctx.fillRect(0, 0, width, height);
  return { ctx, cells };
}
export function paint(
  ctx: CanvasRenderingContext2D,
  cell: Rect,
  slot: Slot,
  img: ImageBitmap,
  radius: number,
) {
  const { x, y, w, h } = cell,
    k = Math.max(w / img.width, h / img.height),
    dw = img.width * k,
    dh = img.height * k;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, x - (dw - w) * slot.x, y - (dh - h) * slot.y, dw, dh);
  ctx.restore();
}
export async function compose(slots: Slot[], layout: Layout) {
  const canvas = document.createElement("canvas"),
    { ctx, cells } = paper(canvas, slots.length, layout);
  for (const [i, s] of slots.entries()) {
    const img = await bitmap(s.photo);
    try {
      paint(ctx, cells[i], s, img, layout.radius);
    } finally {
      img.close();
    }
  }
  return canvas;
}
