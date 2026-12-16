import { useEffect, useState, useRef } from "react";
import {
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  Undo2,
  Redo2,
  X,
} from "lucide-react";
import { bitmap, jpeg, saveFile } from "../lib/media";
import {
  initial,
  clip,
  frame,
  labels,
  ratios,
  presets,
  render,
  type Settings,
  type Tone,
} from "../lib/image-editor";
import { useKeys, type Studio } from "./useAlbum";
export default function PhotoEditorModal({ a }: { a: Studio }) {
  const p = a.editor!,
    canvas = useRef<HTMLCanvasElement>(null),
    [source, setSource] = useState<ImageBitmap>(),
    [tab, T] = useState(0),
    [hold, H] = useState(false),
    [busy, B] = useState(false);
  const [past, P] = useState<Settings[]>([]),
    [future, F] = useState<Settings[]>([]),
    [s, S] = useState(initial);
  const drag = useRef<{
      x: number;
      y: number;
      resize: boolean;
      start: Settings;
    } | null>(null),
    sliding = useRef(false);
  const aspect = source
    ? s.turn % 2
      ? source.height / source.width
      : source.width / source.height
    : 1;
  useEffect(() => {
    let dead = false,
      img: ImageBitmap | undefined;
    bitmap(p)
      .then((b) => {
        if (dead) b.close();
        else {
          img = b;
          setSource(b);
        }
      })
      .catch(a.report);
    return () => {
      dead = true;
      img?.close();
    };
  }, [p.id]);
  useEffect(() => {
    if (!source) return;
    const id = requestAnimationFrame(() =>
      render(canvas.current!, source, hold ? initial : s, true, tab === 0),
    );
    return () => cancelAnimationFrame(id);
  }, [s, source, hold, tab]);
  function change(patch: Partial<Settings>) {
    if (!sliding.current) P((prev) => [...prev.slice(-50), s]);
    F([]);
    S({ ...s, ...patch });
  }
  function close() {
    if (!busy && (!past.length || confirm("放弃未保存的编辑？")))
      a.edit(undefined);
  }
  useKeys((e) => {
    if (e.key === "Escape") close();
  });
  function rotate(step: number) {
    change({ turn: (s.turn + step + 4) % 4, crop: frame(s.ratio, 1 / aspect) });
  }
  function slider(
    key: Tone | "angle" | "strength",
    text: string,
    min = -100,
    max = 100,
  ) {
    return (
      <label className="slider" key={key}>
        <span>{text}</span>
        <input
          type="range"
          aria-label={text}
          min={min}
          max={max}
          value={s[key]}
          onPointerDown={() => {
            P([...past.slice(-50), s]);
            sliding.current = true;
          }}
          onLostPointerCapture={() => (sliding.current = false)}
          onPointerUp={() => (sliding.current = false)}
          onPointerCancel={() => (sliding.current = false)}
          onChange={(e) => change({ [key]: Number(e.target.value) })}
        />
        <output title="双击归零" onDoubleClick={() => change({ [key]: 0 })}>
          {s[key]}
        </output>
      </label>
    );
  }
  async function output(local: boolean) {
    if (!source) return;
    B(true);
    try {
      const out = document.createElement("canvas"),
        title = p.title.slice(0, 115) + " · 精修";
      render(out, source, s, false);
      const file = await jpeg(out, title);
      out.width = 0;
      if (local) saveFile(file, file.name);
      else
        await a.create(file, { title, parent: p.id, series: p.series || p.id });
    } catch (e) {
      a.report(e);
    } finally {
      B(false);
    }
  }
  return (
    <section role="dialog" aria-label="修图工作台" className="studio night">
      <div className="bar row">
        <button aria-label="关闭编辑" onClick={close}>
          <X />
        </button>
        <h2>修图工作台</h2>
        <button
          className="end"
          aria-label="撤销"
          disabled={!past.length}
          onClick={() => {
            S(past.at(-1)!);
            P(past.slice(0, -1));
            F([...future, s]);
          }}
        >
          <Undo2 />
        </button>
        <button
          aria-label="重做"
          disabled={!future.length}
          onClick={() => {
            S(future.at(-1)!);
            F(future.slice(0, -1));
            P([...past, s]);
          }}
        >
          <Redo2 />
        </button>
        <button onClick={() => change(initial)}>重置全部</button>
      </div>
      <div className="workspace">
        <div className="desk">
          <div className="art">
            <canvas ref={canvas} />
            {source && tab === 0 && !hold && (
              <div
                className="crop"
                style={{
                  left: s.crop.x * 100 + "%",
                  top: s.crop.y * 100 + "%",
                  width: s.crop.w * 100 + "%",
                  height: s.crop.h * 100 + "%",
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = {
                    x: e.clientX,
                    y: e.clientY,
                    resize: e.target !== e.currentTarget,
                    start: s,
                  };
                  P([...past.slice(-50), s]);
                  F([]);
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (!d) return;
                  const b = canvas.current!.getBoundingClientRect(),
                    dx = (e.clientX - d.x) / b.width,
                    dy = (e.clientY - d.y) / b.height,
                    c = d.start.crop;
                  const crop = { ...c };
                  if (!d.resize) {
                    crop.x = clip(c.x + dx, 0, 1 - c.w);
                    crop.y = clip(c.y + dy, 0, 1 - c.h);
                  } else if (s.ratio === "自由") {
                    crop.w = clip(c.w + dx, 0.05, 1 - c.x);
                    crop.h = clip(c.h + dy, 0.05, 1 - c.y);
                  } else {
                    const scale = clip(
                      1 + (Math.abs(dx) > Math.abs(dy) ? dx / c.w : dy / c.h),
                      0.05 / Math.max(c.w, c.h),
                      Math.min((1 - c.x) / c.w, (1 - c.y) / c.h),
                    );
                    crop.w = c.w * scale;
                    crop.h = c.h * scale;
                  }
                  S({ ...s, crop });
                }}
                onLostPointerCapture={() => (drag.current = null)}
              >
                <i />
              </div>
            )}
          </div>
          <button
            className="hold"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              H(true);
            }}
            onLostPointerCapture={() => H(false)}
            onKeyDown={(e) => {
              if (e.key === " ") H(true);
            }}
            onPointerUp={() => H(false)}
            onPointerCancel={() => H(false)}
            onKeyUp={() => H(false)}
          >
            按住对比原图
          </button>
        </div>
        <aside className="controls">
          <div className="segments row">
            {["裁剪与旋转", "滤镜预设", "精细调色"].map((label, i) => (
              <button key={i} aria-pressed={tab === i} onClick={() => T(i)}>
                {label}
              </button>
            ))}
          </div>
          {tab === 0 ? (
            <>
              <h3>裁剪比例</h3>
              <div className="choices">
                {["原比例", "自由", ...ratios].map((r) => (
                  <button
                    key={r}
                    aria-pressed={s.ratio === r}
                    onClick={() => change({ ratio: r, crop: frame(r, aspect) })}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <h3>旋转与翻转</h3>
              <div className="row">
                <button aria-label="向左旋转" onClick={() => rotate(-1)}>
                  <RotateCcw />
                </button>
                <button aria-label="向右旋转" onClick={() => rotate(1)}>
                  <RotateCw />
                </button>
                <button
                  aria-label="水平翻转"
                  aria-pressed={s.flip}
                  onClick={() => change({ flip: !s.flip })}
                >
                  <FlipHorizontal />
                </button>
              </div>
              {slider("angle", "拉直", -45, 45)}
            </>
          ) : tab === 1 ? (
            <>
              <h3>滤镜</h3>
              <div className="choices">
                {Object.keys(presets).map((k) => (
                  <button
                    key={k}
                    onClick={() => change({ preset: k, strength: 100 })}
                    aria-pressed={s.preset === k}
                  >
                    {k}
                  </button>
                ))}
              </div>
              {slider("strength", "强度", 0)}
            </>
          ) : (
            (Object.keys(labels) as Tone[]).map((k) =>
              slider(
                k,
                labels[k],
                k === "grain" || k === "vignette" ? 0 : -100,
              ),
            )
          )}
        </aside>
      </div>
      <footer className="bar row">
        <button disabled={busy || !source} onClick={() => output(true)}>
          仅下载本地
        </button>
        <button
          className="solid"
          disabled={busy || !source}
          onClick={() => output(false)}
        >
          {busy ? "处理中…" : "另存为新版本"}
        </button>
      </footer>
    </section>
  );
}
