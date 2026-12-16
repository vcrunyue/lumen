import { useEffect, useState, useRef } from "react";
import { X } from "lucide-react";
import { useKeys, type Studio } from "./useAlbum";
import { clip, ratios } from "../lib/image-editor";
import { bitmap, jpeg, saveFile } from "../lib/media";
import {
  compose,
  paint,
  paper,
  templates,
  geometry,
  type Slot,
} from "../lib/collage";
export default function CollageStudioModal({ a }: { a: Studio }) {
  const [slots, set] = useState<Slot[]>(() =>
      a.collage!.map((photo) => ({ photo, x: 0.5, y: 0.34 })),
    ),
    n = slots.length;
  const [title, name] = useState(
      "拼图 · " + new Date().toLocaleDateString("sv-SE"),
    ),
    [layout, L] = useState({
      ratio: "4:5",
      template: templates(n)[0],
      gap: 16,
      radius: 0,
      color: "#faf8f3",
    }),
    [swap, mode] = useState(false),
    [ready, R] = useState(false),
    [busy, B] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    images = useRef(new Map<string, ImageBitmap>()),
    drag = useRef<{ index: number; slot: Slot; x: number; y: number } | null>(
      null,
    );
  useEffect(() => {
    let dead = false;
    const map = images.current;
    Promise.all(
      a.collage!.map(async (p) => {
        const img = await bitmap(p, true);
        if (dead) img.close();
        else map.set(p.id, img);
      }),
    )
      .then(() => {
        if (!dead) R(true);
      })
      .catch(a.report);
    return () => {
      dead = true;
      map.forEach((b) => b.close());
      map.clear();
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const { ctx, cells } = paper(canvas.current!, n, layout, 0.4);
    slots.forEach((s, i) =>
      paint(ctx, cells[i], s, images.current.get(s.photo.id)!, layout.radius),
    );
  }, [slots, layout, ready, n]);
  function close() {
    if (!busy) a.compose(undefined);
  }
  useKeys((e) => {
    if (e.key === "Escape") close();
  });
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect(),
      { width, height, cells } = geometry(n, layout);
    const x = ((e.clientX - b.left) * width) / b.width,
      y = ((e.clientY - b.top) * height) / b.height;
    return {
      x,
      y,
      index: cells.findIndex(
        (c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h,
      ),
      cells,
    };
  }
  async function output(local: boolean) {
    B(true);
    try {
      const c = await compose(slots, layout),
        file = await jpeg(c, title.trim());
      c.width = 0;
      if (local) saveFile(file, file.name);
      else
        await a.create(file, {
          title: title.trim(),
          members: slots.map((s) => s.photo.id),
        });
    } catch (e) {
      a.report(e);
    } finally {
      B(false);
    }
  }
  return (
    <section className="studio night" role="dialog" aria-label="拼图工坊">
      <div className="bar row">
        <button aria-label="关闭拼图" onClick={close}>
          <X />
        </button>
        <h2>拼图工坊</h2>
        <div className="end segments row">
          {["调整构图", "交换位置"].map((t, i) => (
            <button
              key={i}
              aria-pressed={swap === !!i}
              onClick={() => mode(!!i)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="workspace">
        <div className="desk">
          <canvas
            ref={canvas}
            aria-label="拼图预览"
            style={{ cursor: swap ? "move" : "grab" }}
            onPointerDown={(e) => {
              if (!ready) return;
              const { x, y, index } = point(e);
              if (index < 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x, y, index, slot: slots[index] };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || swap) return;
              const { x, y, cells } = point(e),
                c = cells[d.index],
                img = images.current.get(d.slot.photo.id)!,
                scale = Math.max(c.w / img.width, c.h / img.height),
                dx = img.width * scale - c.w,
                dy = img.height * scale - c.h;
              set(
                slots.map((s, i) =>
                  i === d.index
                    ? {
                        ...s,
                        x: dx > 0.01 ? clip(d.slot.x - (x - d.x) / dx) : s.x,
                        y: dy > 0.01 ? clip(d.slot.y - (y - d.y) / dy) : s.y,
                      }
                    : s,
                ),
              );
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              if (d && swap) {
                const { index } = point(e);
                if (index >= 0) {
                  const next = [...slots];
                  [next[index], next[d.index]] = [next[d.index], next[index]];
                  set(next);
                }
              }
              drag.current = null;
            }}
            onPointerCancel={() => (drag.current = null)}
          />
        </div>
        <aside className="controls">
          <label>
            拼图标题
            <input
              value={title}
              maxLength={120}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <h3>版式模板</h3>
          <div className="choices">
            {templates(n).map((t) => (
              <button
                key={t}
                aria-pressed={layout.template === t}
                onClick={() => L({ ...layout, template: t })}
              >
                {t}
              </button>
            ))}
          </div>
          <h3>画布比例</h3>
          <div className="choices">
            {[...ratios, "2:1"].map((r) => (
              <button
                key={r}
                aria-pressed={layout.ratio === r}
                onClick={() => L({ ...layout, ratio: r })}
              >
                {r}
              </button>
            ))}
          </div>
          {(["gap", "radius"] as const).map((k) => (
            <label key={k} className="slider">
              {k === "gap" ? "间距" : "圆角"}
              <input
                type="range"
                min="0"
                max={k === "gap" ? 48 : 32}
                value={layout[k]}
                onChange={(e) => L({ ...layout, [k]: +e.target.value })}
              />
              <output>{layout[k]}</output>
            </label>
          ))}
          <h3>背景色</h3>
          <div className="row">
            {["#faf8f3", "#ffffff", "#ecebe4", "#173c32", "#121514"].map(
              (color, i) => (
                <button
                  key={color}
                  aria-label={["宣纸白", "纯白", "暖灰", "墨绿", "炭黑"][i]}
                  aria-pressed={layout.color === color}
                  className="swatch"
                  onClick={() => L({ ...layout, color })}
                >
                  <span style={{ background: color }} />
                </button>
              ),
            )}
          </div>
        </aside>
      </div>
      <footer className="bar row">
        <button
          disabled={!title.trim() || busy || !ready}
          onClick={() => output(true)}
        >
          仅下载本地
        </button>
        <button
          className="solid"
          disabled={!title.trim() || busy || !ready}
          onClick={() => output(false)}
        >
          {busy ? "正在合成…" : "保存到相册"}
        </button>
      </footer>
    </section>
  );
}
