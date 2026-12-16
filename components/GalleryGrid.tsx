import { Heart, Download, SlidersHorizontal, Layers } from "lucide-react";
import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { date, url } from "../lib/media";
import type { Studio } from "./useAlbum";
export function GalleryGrid({ a }: { a: Studio }) {
  const [expanded, expand] = useState<string[]>([]);
  useEffect(() => expand([]), [a.stack, a.tab]);
  const series = new Map<string, number>();
  if (a.stack && !a.selection)
    for (const p of a.list)
      if (p.series && !expanded.includes(p.series))
        series.set(p.series, (series.get(p.series) || 0) + 1);
  const seen = new Set<string>();
  return (
    <motion.section
      className="gallery"
      key={a.tab}
      initial={{ opacity: 0.76, y: 5 }}
      transition={{ duration: 0.18 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {a.list.map((p) => {
        const key = p.series || "",
          count = series.get(key) || 1;
        if (count > 1 && seen.has(key)) return null;
        seen.add(key);
        const selected = a.selection?.includes(p.id);
        return (
          <article key={p.id} className={count > 1 ? "stack" : ""}>
            <button
              className="frame"
              aria-pressed={selected}
              onClick={() =>
                count > 1
                  ? expand([...expanded, key])
                  : a.selection
                    ? a.select(
                        selected
                          ? a.selection.filter((id) => id !== p.id)
                          : [...a.selection, p.id],
                      )
                    : a.open(p)
              }
            >
              <img
                src={url(p)}
                width={p.width}
                height={p.height}
                loading="lazy"
                alt={p.title}
              />
              <span className="badges">
                {[
                  p.original && "本人原照",
                  p.id === a.album?.profile.look && "定妆",
                  !!p.members?.length && "拼图",
                  p.parent && "版本链",
                ]
                  .filter(Boolean)
                  .map((t) => (
                    <span key={String(t)}>{t}</span>
                  ))}
              </span>
              {count > 1 && (
                <span className="count">
                  <Layers />
                  {count} 张
                </span>
              )}
              {a.selection && (
                <span className="check">
                  {selected ? a.selection.indexOf(p.id) + 1 : ""}
                </span>
              )}
            </button>
            {!a.selection && !p.deleted && (
              <button
                aria-label="收藏"
                className="heart"
                aria-pressed={p.favorite}
                disabled={a.saving}
                onClick={() => a.update({ op: "favorite", ids: [p.id] })}
              >
                <Heart fill={p.favorite ? "currentColor" : "none"} />
              </button>
            )}
            <div className="row caption">
              <div>
                <p title={p.title}>{p.title}</p>
                <small>{date(p.at)}</small>
              </div>
              {!a.selection && (
                <div className="quick row">
                  <button
                    aria-label="下载"
                    disabled={a.downloading}
                    onClick={() => a.exportPhotos([p])}
                  >
                    <Download />
                  </button>
                  {!p.deleted && (
                    <button aria-label="编辑" onClick={() => a.edit(p)}>
                      <SlidersHorizontal />
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}
      {!a.list.length && (
        <div className="empty">
          {a.query || a.type
            ? "没有匹配的照片"
            : ["上传第一张作品", "还没有收藏的作品", "回收站是空的"][a.tab]}
        </div>
      )}
    </motion.section>
  );
}
