import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  X,
  Info,
  Download,
  Trash2,
  SlidersHorizontal,
  Columns2,
  ScanFace,
} from "lucide-react";
import type { Photo } from "../lib/model";
import { url, date } from "../lib/media";
import { type Studio, useKeys } from "./useAlbum";
function versions(photos: Photo[], p: Photo) {
  if (p.deleted) return [p];
  const chain = new Set([p.id]);
  // Expand the parent graph in both directions, tolerating missing ancestors.
  let changed = true;
  while (changed) {
    changed = false;
    for (const x of photos) {
      if (x.deleted || chain.has(x.id)) continue;
      if (
        (p.series && x.series === p.series) ||
        (x.parent && chain.has(x.parent)) ||
        photos.some((y) => chain.has(y.id) && y.parent === x.id)
      ) {
        chain.add(x.id);
        changed = true;
      }
    }
  }
  return photos.filter((x) => chain.has(x.id)).reverse();
}
type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function Stage({
  p,
  before,
  move,
}: {
  p: Photo;
  before?: Photo;
  move: (d: number) => void;
}) {
  const [split, set] = useState(50),
    [scale, zoom] = useState(1),
    [pos, pan] = useState({ x: 0, y: 0 });
  const box = useRef<HTMLDivElement>(null),
    points = useRef(new Map<number, Point>()),
    start = useRef<Point | null>(null);
  function resize(value: number) {
    const z = Math.min(4, Math.max(1, value));
    zoom(z);
    if (z === 1) pan({ x: 0, y: 0 });
  }
  useEffect(() => {
    const el = box.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      zoom((v) => Math.max(1, Math.min(4, v * Math.exp(-e.deltaY * 0.002))));
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => {
    if (scale === 1) pan({ x: 0, y: 0 });
  }, [scale]);
  const transform =
    "translate(" + pos.x + "px," + pos.y + "px) scale(" + scale + ")";
  return (
    <div className="stage" ref={box}>
      <div
        className="gesture"
        onDoubleClick={() => resize(scale === 1 ? 2 : 1)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const xy = { x: e.clientX, y: e.clientY };
          points.current.set(e.pointerId, xy);
          start.current = points.current.size === 1 ? xy : null;
        }}
        onPointerMove={(e) => {
          const map = points.current,
            prev = map.get(e.pointerId);
          if (!prev) return;
          const xy = { x: e.clientX, y: e.clientY },
            other = [...map].find(([id]) => id !== e.pointerId)?.[1];
          map.set(e.pointerId, xy);
          if (other)
            resize(
              (scale * distance(xy, other)) /
                Math.max(1, distance(prev, other)),
            );
          else if (scale > 1) {
            const el = e.currentTarget;
            const bound = (v: number, size: number) =>
              Math.sign(v) * Math.min(Math.abs(v), (size * (scale - 1)) / 2);
            pan((last) => ({
              x: bound(last.x + xy.x - prev.x, el.clientWidth),
              y: bound(last.y + xy.y - prev.y, el.clientHeight),
            }));
          }
        }}
        onPointerCancel={(e) => {
          points.current.delete(e.pointerId);
          start.current = null;
        }}
        onPointerUp={(e) => {
          points.current.delete(e.pointerId);
          const s = start.current;
          start.current = null;
          if (
            s &&
            scale === 1 &&
            Math.abs(e.clientX - s.x) > Math.max(55, Math.abs(e.clientY - s.y))
          )
            move(e.clientX < s.x ? 1 : -1);
        }}
      >
        <img
          alt={p.title}
          draggable={false}
          style={{ transform }}
          src={url(p, false)}
        />
        {before && (
          <div
            className="before"
            style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
          >
            <img
              alt="对比原图"
              draggable={false}
              style={{ transform }}
              src={url(before, false)}
            />
          </div>
        )}
      </div>
      {before && (
        <>
          <span className="splitLabel">BEFORE</span>
          <span className="splitLabel after">AFTER</span>
          <div
            role="slider"
            aria-label="对比分隔线"
            aria-valuenow={split}
            tabIndex={0}
            className="divider"
            style={{ left: split + "%" }}
            onKeyDown={(e) => {
              if (e.key.startsWith("Arrow")) {
                e.stopPropagation();
                set(
                  Math.min(
                    100,
                    Math.max(0, split + (e.key === "ArrowLeft" ? -2 : 2)),
                  ),
                );
              }
            }}
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const b = box.current!.getBoundingClientRect();
                set(
                  Math.max(
                    0,
                    Math.min(100, ((e.clientX - b.left) / b.width) * 100),
                  ),
                );
              }
            }}
          ></div>
        </>
      )}
      {!before && (
        <>
          <button className="back" aria-label="上一张" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button className="next" aria-label="下一张" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </>
      )}
      <button className="resetZoom" title="缩放复位" onClick={() => resize(1)}>
        {Math.round(scale * 100)}%
      </button>
    </div>
  );
}
export function Lightbox({ a }: { a: Studio }) {
  const p = a.active!,
    session = a.viewer!,
    index = session.ids.indexOf(p.id);
  const chain = versions(a.photos, p),
    i = chain.indexOf(p),
    parent = chain.find((x) => x.id === p.parent && !x.deleted);
  const choices = [
    ...new Set([
      ...(parent ? [parent] : []),
      ...a.originals.filter((x) => x.id !== p.id),
    ]),
  ];
  const [checked, mark] = useState<string[]>([]),
    visible = chain.filter((x) => !x.hiddenHistory);
  const [before, compare] = useState(
      session.compare ? choices[0]?.id || "" : "",
    ),
    [info, drawer] = useState(false),
    [rename, editing] = useState(false),
    [title, name] = useState(p.title),
    [note, annotate] = useState(p.note || ""),
    [tags, tag] = useState(p.tags?.join("，") || ""),
    [series, group] = useState(p.series || "");
  function move(n: number) {
    const ids = session.ids;
    const id = ids[(index + n + ids.length) % ids.length];
    if (a.byId(id)) a.view({ id, ids });
  }
  function close() {
    a.view(undefined);
  }
  function favorite() {
    if (!p.deleted && !p.original) a.update({ op: "favorite", ids: [p.id] });
  }
  function toggle() {
    compare(before ? "" : choices[0]?.id || "");
  }
  function jump(x: Photo) {
    a.open(x, chain.includes(x) ? chain : [x]);
  }
  const prev = parent || chain[i - 1],
    next = chain.find((x) => x.parent === p.id) || chain[i + 1];
  useKeys((e) => {
    if (e.repeat && !e.key.startsWith("Arrow")) return;
    switch (e.key.toLowerCase()) {
      case "escape":
        info ? drawer(false) : close();
        break;
      case "arrowleft":
        move(-1);
        break;
      case "arrowright":
        move(1);
        break;
      case "f":
        favorite();
        break;
      case "c":
        toggle();
        break;
      case "e":
        if (!p.deleted && !p.inspiration) a.edit(p);
    }
  }, !a.editor && !a.ask);
  function strip(list: Photo[]) {
    return (
      <div className="strip">
        {list.map((x) => (
          <button
            aria-pressed={p.id === x.id}
            key={x.id}
            onClick={() => jump(x)}
          >
            <img src={url(x)} alt={x.title} />
          </button>
        ))}
      </div>
    );
  }
  return (
    <section className="viewer night" role="dialog" aria-label="大图展厅">
      <div className="bar row">
        {rename ? (
          <input
            aria-label="作品标题"
            autoFocus
            maxLength={120}
            value={title}
            onChange={(e) => name(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                editing(false);
                name(p.title);
                e.stopPropagation();
                return;
              }
              if (e.key === "Enter" && !e.nativeEvent.isComposing)
                e.currentTarget.blur();
            }}
            onBlur={async () => {
              editing(false);
              if (
                title !== p.title &&
                !(await a.update({ op: "meta", ids: [p.id], meta: { title } }))
              )
                name(p.title);
            }}
          />
        ) : (
          <button
            className="rename"
            aria-label="重命名"
            disabled={p.deleted}
            onClick={() => editing(true)}
          >
            <span>{p.title}</span>
          </button>
        )}
        <small>
          {index + 1} / {session.ids.length}
        </small>
        <span className="wide">
          {p.original
            ? "原照"
            : p.id === a.album?.profile.look
              ? "定妆"
              : p.members?.length
                ? "拼图"
                : "作品"}
        </span>
        <button
          className="end"
          aria-label="信息"
          aria-pressed={info}
          onClick={() => drawer(!info)}
        >
          <Info />
        </button>
        <button aria-label="关闭大图" onClick={close}>
          <X />
        </button>
      </div>
      <div className="viewport row">
        <Stage
          p={p}
          before={choices.find((x) => x.id === before)}
          move={move}
        />
        {info && (
          <aside className="drawer">
            <div className="row spread">
              <h2>作品信息</h2>
              <button aria-label="关闭信息" onClick={() => drawer(false)}>
                <X />
              </button>
            </div>
            <p>
              {p.width} × {p.height}　{date(p.at)}
            </p>
            <label>
              所属系列
              <input
                disabled={p.deleted}
                value={series}
                maxLength={64}
                onChange={(e) => group(e.target.value)}
              />
            </label>
            <label>
              标签
              <input
                disabled={p.deleted}
                placeholder="用逗号分隔"
                value={tags}
                onChange={(e) => tag(e.target.value)}
              />
            </label>
            <label>
              备注
              <textarea
                disabled={p.deleted}
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => annotate(e.target.value)}
              />
            </label>
            {!p.deleted && (
              <button
                className="solid"
                disabled={a.saving}
                onClick={async () => {
                  if (
                    await a.update({
                      op: "meta",
                      ids: [p.id],
                      meta: { tags: tags.split(/[,，]/), note, series },
                    })
                  )
                    a.tell("信息已保存");
                }}
              >
                保存信息
              </button>
            )}
            {!!p.members?.length && (
              <>
                <h3>拼图原片</h3>
                {strip(a.resolve(p.members))}
              </>
            )}
            {!p.inspiration && (
              <>
                <h3>版本历史 · {visible.length}</h3>
                {strip(visible)}
                <details>
                  <summary>管理历史</summary>
                  {visible.map((x) => (
                    <label className="row" key={x.id}>
                      <input
                        type="checkbox"
                        checked={checked.includes(x.id)}
                        onChange={(e) =>
                          mark(
                            e.target.checked
                              ? [...checked, x.id]
                              : checked.filter((id) => id !== x.id),
                          )
                        }
                      />
                      {x.title}
                    </label>
                  ))}
                  <button
                    disabled={!checked.length}
                    className="danger"
                    onClick={async () => {
                      if (
                        confirm(
                          "从历史中移除所选记录？照片和版本关联会保留。",
                        ) &&
                        (await a.update({ op: "forgetVersions", ids: checked }))
                      )
                        mark([]);
                    }}
                  >
                    移除历史记录
                  </button>
                </details>
              </>
            )}
          </aside>
        )}
      </div>
      <div className="bar actions row">
        {prev && <button onClick={() => jump(prev)}>上一版</button>}
        {next && <button onClick={() => jump(next)}>下一版</button>}
        {!!choices.length && (
          <button aria-pressed={!!before} onClick={toggle}>
            <Columns2 />
            对比
          </button>
        )}
        {before && (
          <select
            aria-label="选择对比图"
            value={before}
            onChange={(e) => compare(e.target.value)}
          >
            {choices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        )}
        {p.inspiration && !p.deleted && (
          <button onClick={() => a.usePhoto(p)}>用于创作</button>
        )}
        {!p.deleted && !p.inspiration && (
          <>
            <button onClick={() => a.edit(p)}>
              <SlidersHorizontal />
              编辑
            </button>
            {!p.original && !p.inspiration && (
              <>
                <button
                  aria-label="收藏"
                  aria-pressed={p.favorite}
                  onClick={favorite}
                >
                  <Heart fill={p.favorite ? "currentColor" : "none"} />
                </button>
                <button
                  aria-label="设为定妆"
                  disabled={a.saving || p.id === a.album?.profile.look}
                  onClick={async () => {
                    if (
                      await a.update({
                        op: "profile",
                        ids: [],
                        profile: { look: p.id },
                      })
                    )
                      a.tell("已设为定妆");
                  }}
                >
                  <ScanFace />
                  <span className="wide">设为定妆</span>
                </button>
              </>
            )}
          </>
        )}
        <button
          aria-label="下载原图"
          disabled={a.downloading}
          onClick={() => a.exportPhotos([p])}
        >
          <Download />
        </button>
        {p.deleted && <button onClick={() => a.remove([p], true)}>恢复</button>}
        <button
          className="danger"
          aria-label={p.deleted ? "永久删除" : "删除"}
          onClick={() => a.confirm([p])}
        >
          <Trash2 />
          {p.deleted && "永久删除"}
        </button>
      </div>
    </section>
  );
}
