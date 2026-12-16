export const labels = {
  exposure: "曝光",
  contrast: "对比度",
  high: "高光",
  shadow: "阴影",
  temp: "色温",
  tint: "色调",
  sat: "饱和度",
  vignette: "暗角",
  grain: "胶片颗粒",
};
export type Tone = keyof typeof labels;
const neutral = {
  exposure: 0,
  contrast: 0,
  high: 0,
  shadow: 0,
  temp: 0,
  tint: 0,
  sat: 0,
  vignette: 0,
  grain: 0,
};
export const presets: Record<string, Partial<typeof neutral>> = {
  原图: {},
  清冷通透: {
    temp: -23,
    contrast: 10,
    exposure: 6,
    high: -16,
    shadow: 14,
    sat: -9,
  },
  日系空气: { exposure: 15, contrast: -14, shadow: 24, temp: 7, sat: -14 },
  柔和胶片: {
    contrast: -16,
    temp: 10,
    tint: 9,
    grain: 32,
    shadow: 12,
    vignette: 12,
  },
  暖调午后: { temp: 36, sat: 12, contrast: 7, high: -12, vignette: 14 },
  质感黑白: { sat: -100, contrast: 29, grain: 20, shadow: 7 },
};
export const ratios = ["4:5", "3:4", "1:1", "16:9"];
export const fraction = (s: string) => {
  const [x, y] = s.split(":").map(Number);
  return x / y;
};
export const clip = (x: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, x));
export const full = { x: 0, y: 0, w: 1, h: 1 };
export const initial = {
  ...neutral,
  turn: 0,
  flip: false,
  angle: 0,
  crop: full,
  ratio: "原比例",
  preset: "原图",
  strength: 100,
};
export type Settings = typeof initial;
export function frame(ratio: string, aspect: number) {
  if (ratio === "自由" || ratio === "原比例") return full;
  const factor = fraction(ratio) / aspect,
    w = Math.min(1, factor),
    h = Math.min(1, 1 / factor);
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}
function adjust(ctx: CanvasRenderingContext2D, s: Settings) {
  const { width: w, height: h } = ctx.canvas,
    params = { ...neutral };
  for (const key of Object.keys(params) as Tone[])
    params[key] = clip(
      s[key] + ((presets[s.preset][key] || 0) * s.strength) / 100,
      -100,
      100,
    );
  const { exposure, contrast, high, shadow, temp, tint, sat, vignette, grain } =
    params;
  const gain = 2 ** (exposure / 60),
    slope = 2 ** (contrast / 100),
    chroma = 1 + sat / 100;
  // Work in strips so full resolution export never copies the entire buffer twice.
  let seed = 13;
  for (let y = 0; y < h; y += 256) {
    const block = ctx.getImageData(0, y, w, Math.min(h - y, 256)),
      d = block.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2],
        t = lum / 255;
      const radius =
        (((i / 4) % w) / w - 0.5) ** 2 +
        ((y + Math.floor(i / 4 / w)) / h - 0.5) ** 2;
      seed = (1664525 * seed + 1013904223) >>> 0;
      const light =
        ((lum * gain - 128) * slope +
          128 +
          shadow * (1 - t) ** 2 +
          high * t * t) *
          (1 - vignette * radius * 0.018) +
        (seed / 4294967296 - 0.5) * grain * 0.56;
      const c = chroma * gain * slope;
      d[i] = light + (d[i] - lum) * c + temp * 0.47 + tint * 0.12;
      d[i + 1] = light + (d[i + 1] - lum) * c - tint * 0.4;
      d[i + 2] = light + (d[i + 2] - lum) * c - temp * 0.47 + tint * 0.12;
    }
    ctx.putImageData(block, 0, y);
  }
}
export function render(
  canvas: HTMLCanvasElement,
  source: ImageBitmap,
  s: Settings,
  preview: boolean,
  uncropped = false,
) {
  const [w, h] =
    s.turn % 2 ? [source.height, source.width] : [source.width, source.height];
  const crop = uncropped ? full : s.crop,
    k = preview ? Math.min(1, 1280 / Math.max(w, h)) : 1;
  canvas.width = Math.max(1, Math.round(w * crop.w * k));
  canvas.height = Math.max(1, Math.round(h * crop.h * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const rad = (s.angle * Math.PI) / 180,
    zoom = Math.cos(rad) + Math.max(w / h, h / w) * Math.abs(Math.sin(rad));
  ctx.save();
  ctx.scale(k, k);
  ctx.translate((0.5 - crop.x) * w, (0.5 - crop.y) * h);
  ctx.rotate(rad);
  ctx.scale(s.flip ? -zoom : zoom, zoom);
  ctx.rotate((s.turn * Math.PI) / 2);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  ctx.restore();
  adjust(ctx, s);
}
