import { useEffect, useState } from "react";
import { ChevronDown, ArrowUpRight } from "lucide-react";
import { url } from "../lib/media";
import type { Studio } from "./useAlbum";
export function HeroBanner({ a }: { a: Studio }) {
  const [mini, set] = useState(false);
  useEffect(() => set(localStorage.lumenMini === "1"), []);
  const p = a.cover;
  return (
    <section className={"hero row " + (mini ? "mini" : "")}>
      {p && !mini && (
        <button
          className="portrait"
          aria-label="预览封面"
          onClick={() => a.open(p, p.original ? a.originals : a.works)}
        >
          <img src={url(p)} alt="" />
        </button>
      )}
      <div className="identity">
        <small>PORTRAIT ARCHIVE</small>
        <div className="row">
          <h1>我的形象</h1>
          {!mini && (
            <div className="tags">
              {a.album?.profile.style
                .split(/[、，·,]/)
                .filter(Boolean)
                .map((t, i) => (
                  <span key={i}>{t}</span>
                ))}
            </div>
          )}
        </div>
        <p>
          作品 {a.works.length}　收藏 {a.groups[1].length}　原照{" "}
          {a.originals.length}
        </p>
      </div>
      <button className="outline" onClick={() => a.manage(true)}>
        管理形象
        <ArrowUpRight />
      </button>
      <button
        aria-label={mini ? "展开形象" : "折叠形象"}
        onClick={() => {
          localStorage.lumenMini = mini ? "0" : "1";
          set(!mini);
        }}
      >
        <ChevronDown style={{ transform: mini ? "" : "rotate(180deg)" }} />
      </button>
    </section>
  );
}
