import { useState } from "react";
import { Plus, Ellipsis, X, FolderOpen } from "lucide-react";
import { kinds } from "../lib/model";
import { url } from "../lib/media";
import type { Studio } from "./useAlbum";
export function Library({ a }: { a: Studio }) {
  const [action, set] = useState(""),
    [title, name] = useState("");
  const folders = a.album?.collections || [],
    folder = folders.find((x) => x.id === a.folder);
  function choose(id: string) {
    a.choose(id);
    a.switchTab(0);
    a.search("");
  }
  if (a.section === 2)
    return (
      <section className="library">
        <h1>灵感库</h1>
        <div className="row">
          {(["", ...kinds] as const).map((k) => (
            <button
              key={k}
              aria-pressed={k === a.category}
              onClick={() => {
                a.categorize(k);
                a.switchTab(0);
              }}
            >
              {k || "全部"}
            </button>
          ))}
          <small>上传至{a.category || "场景"}</small>
        </div>
      </section>
    );
  return (
    <section className="collections">
      <div className="row shelves">
        <button aria-pressed={!a.folder} onClick={() => choose("")}>
          全部作品
        </button>
        <button
          aria-pressed={a.folder === "none"}
          onClick={() => choose("none")}
        >
          未分类
        </button>
        {folders.map((f) => {
          const works = a.works.filter((p) => p.collection === f.id),
            cover = works.find((p) => p.id === f.cover) || works[0];
          return (
            <button
              key={f.id}
              aria-pressed={f === folder}
              onClick={() => choose(f.id)}
            >
              {cover ? <img alt="" src={url(cover)} /> : <FolderOpen />}
              {f.name} · {works.length}
            </button>
          );
        })}
        <button
          aria-label="新建作品集"
          onClick={() => {
            set("newCollection");
            name("");
          }}
        >
          <Plus />
          新建作品集
        </button>
        {folder && (
          <button
            aria-label="管理作品集"
            onClick={() => {
              name(folder.name);
              set("renameCollection");
            }}
          >
            <Ellipsis />
          </button>
        )}
      </div>
      {action && (
        <div className="shade">
          <form
            className="panel"
            onKeyDown={(e) => {
              if (e.key === "Escape") set("");
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await a.update({
                  op: action,
                  name: title,
                  collection: folder?.id,
                  ids: [],
                })
              )
                set("");
            }}
          >
            <h2>{action === "newCollection" ? "新建作品集" : "管理作品集"}</h2>
            <label>
              作品集名称
              <input
                required
                autoFocus
                value={title}
                maxLength={64}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <div className="row">
              {folder && action === "renameCollection" && (
                <button
                  type="button"
                  className="danger"
                  onClick={async () => {
                    if (
                      confirm("删除作品集？全部照片会保留在未分类。") &&
                      (await a.update({
                        op: "dropCollection",
                        collection: folder.id,
                        ids: [],
                      }))
                    ) {
                      choose("");
                      set("");
                    }
                  }}
                >
                  删除作品集
                </button>
              )}
              <button type="button" className="end" onClick={() => set("")}>
                取消
              </button>
              <button className="solid">保存名称</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
export function Organize({ a }: { a: Studio }) {
  const p = a.menu,
    [title, name] = useState(p?.title || ""),
    [series, group] = useState(a.album?.seriesNames?.[p?.series || ""] || "");
  const items = p ? [p] : a.chosen,
    ids = items.map((x) => x.id);
  function close() {
    a.options(undefined);
    a.moveTo(false);
  }
  async function apply(op: string, collection?: string) {
    if (
      await a.update({ op, ids, collection, meta: { title }, name: series })
    ) {
      close();
      a.select(null);
      a.tell("已更新");
    }
  }
  return (
    <div className="shade organize">
      <section
        className="panel"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close();
          }
        }}
      >
        <div className="row spread">
          <h2>{p ? "管理照片" : "移动到作品集"}</h2>
          <button aria-label="关闭菜单" onClick={close}>
            <X />
          </button>
        </div>
        {p && (
          <>
            <label>
              照片名称
              <div className="row">
                <input
                  autoFocus
                  maxLength={120}
                  value={title}
                  onChange={(e) => name(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing)
                      apply("meta");
                  }}
                />
                <button onClick={() => apply("meta")}>重命名</button>
              </div>
            </label>
            {p.inspiration && (
              <button
                className="solid"
                onClick={() => {
                  a.usePhoto(p);
                  close();
                }}
              >
                用于创作
              </button>
            )}
            {!p.original && !p.inspiration && p.series && (
              <label>
                系列名称
                <div className="row">
                  <input
                    placeholder="输入系列名称"
                    maxLength={64}
                    value={series}
                    onChange={(e) => group(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing)
                        apply("seriesName");
                    }}
                  />
                  <button onClick={() => apply("seriesName")}>
                    重命名系列
                  </button>
                </div>
              </label>
            )}
            {p.collection && (
              <button onClick={() => apply("cover", p.collection)}>
                设为作品集封面
              </button>
            )}
            <button
              className="danger"
              onClick={() => {
                close();
                a.confirm(items);
              }}
            >
              移入回收站
            </button>
          </>
        )}
        {!p?.original && !p?.inspiration && (
          <>
            <h3>移动到</h3>
            <div className="shelves row">
              <button onClick={() => apply("move", "")}>未分类</button>
              {a.album?.collections?.map((f) => (
                <button
                  key={f.id}
                  aria-pressed={p?.collection === f.id}
                  onClick={() => apply("move", f.id)}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
