"use client";
import { useEffect, useState, useRef } from "react";
import {
  Aperture,
  ArrowUpRight,
  Sun,
  Moon,
  Heart,
  Trash2,
  Check,
  Download,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  X,
  Upload,
  LogOut,
  RotateCcw,
  Grid2X2,
  SquareCheck,
  Plus,
  ArrowRight,
} from "lucide-react";
import { motion } from "motion/react";
import { api, send, collage } from "../lib/upload";
import type { Album, Photo, Profile } from "../lib/model";
const url = (p: Photo, thumb = true) =>
  "/api?id=" + p.id + (thumb ? "&thumb" : "");
const tabs = ["作品集", "我的收藏", "回收站"];
function save(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
async function download(list: Photo[]) {
  if (list.length === 1)
    return save(
      url(list[0], false) + "&download",
      "Lumen-" + list[0].id + "." + list[0].path.split(".").pop(),
    );
  const { zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  for (const p of list) {
    const r = await fetch(url(p, false));
    if (!r.ok) throw Error("下载失败");
    files[p.path.split("/").pop()!] = new Uint8Array(await r.arrayBuffer());
  }
  const href = URL.createObjectURL(
    new Blob([new Uint8Array(zipSync(files, { level: 0 }))]),
  );
  save(href, "Lumen.zip");
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export default function Page() {
  const [s, set] = useState<Album | null>(),
    [dark, theme] = useState(false),
    [busy, wait] = useState(false),
    [msg, tell] = useState(""),
    [tab, T] = useState(0),
    [sel, S] = useState<string[] | null>(null),
    [current, C] = useState(""),
    [zoom, Z] = useState(false),
    [profile, P] = useState(false),
    [ask, A] = useState(""),
    [preview, M] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    touch = useRef(0),
    original = useRef(false);
  async function load() {
    const a = await api();
    set((prev) => (prev && prev.revision > a.revision ? prev : a));
    M(a.mock);
    if (a.pending.length) set(await api({ op: "clean" }));
  }
  useEffect(() => {
    if (!s || busy || profile || current || sel || ask) return;
    const refresh = () => {
      if (document.visibilityState === "visible")
        load().catch((e) => {
          if (e.status === 401) set(null);
          else tell("无法同步最新作品");
        });
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [s, busy, profile, current, sel, ask]);
  async function run(f: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await f();
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 401) {
        set(null);
        P(false);
        C("");
        S(null);
        A("");
      }
      if (err.status === 409 || err.status === 503)
        await load().catch(() => {});
      tell(err.message || "操作未完成，请重试");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    theme(localStorage.theme === "dark");
    load().catch((e) => {
      if (e.status !== 401) tell("无法读取图库，请刷新重试");
      set(null);
    });
  }, []);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => tell(""), 4200);
      return () => clearTimeout(t);
    }
  }, [msg]);
  const photos = s?.photos || [],
    works = photos.filter((p) => !p.original && !p.deleted),
    orig = photos.filter((p) => p.original && !p.deleted),
    groups = [
      works,
      works.filter((p) => p.favorite),
      photos.filter((p) => p.deleted),
    ];
  const list = groups[tab],
    cover =
      works.find((p) => p.id === s?.profile.look) ||
      works.find((p) => p.title.includes("03C")) ||
      works[0] ||
      orig[0];
  const active = photos.find((p) => p.id === current),
    selected = active
      ? [active]
      : (sel || [])
          .map((id) => photos.find((p) => p.id === id)!)
          .filter(Boolean);
  const gallery = profile
    ? orig
    : active && !list.includes(active)
      ? works
      : list;
  function move(n: number) {
    if (active) {
      Z(false);
      C(
        gallery[(gallery.indexOf(active) + n + gallery.length) % gallery.length]
          ?.id || "",
      );
    }
  }
  function close() {
    if (ask) A("");
    else if (current) C("");
    else if (profile) P(false);
    else S(null);
    Z(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (busy) return;
      if (e.key === "Escape") close();
      if (ask || !active) return;
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    }
    window.addEventListener("keydown", key);
    document.body.style.overflow = active || profile || ask ? "hidden" : "";
    return () => window.removeEventListener("keydown", key);
  });
  function update(
    op: string,
    ids = selected.map((p) => p.id),
    data?: Partial<Profile>,
  ) {
    return run(async () => {
      set(await api({ op, ids, profile: data, revision: s?.revision }));
      if (op !== "favorite") {
        A("");
        C("");
        S(null);
        Z(false);
      }
      tell(
        (
          {
            favorite: "收藏已更新",
            restore: "已恢复",
            trash: "已移入回收站",
            purge: "已永久删除",
            profile: "形象资料已更新",
          } as Record<string, string>
        )[op],
      );
    });
  }
  function choose(isOriginal = false) {
    original.current = isOriginal;
    file.current?.click();
  }
  function upload(files: File[], isOriginal: boolean) {
    run(async () => {
      for (const f of files) set(await send(f, isOriginal));
      tell("已收录 " + files.length + " 张照片");
    });
  }
  const actions = (
    <>
      <button
        disabled={!selected.length}
        onClick={() => run(() => download(selected))}
      >
        <Download />
        下载
      </button>
      {tab === 2 && !profile && active?.deleted !== false ? (
        <>
          <button disabled={!selected.length} onClick={() => update("restore")}>
            <RotateCcw />
            恢复
          </button>
          <button
            className="danger"
            disabled={!selected.length}
            onClick={() => A("purge")}
          >
            <Trash2 />
            永久删除
          </button>
        </>
      ) : (
        <>
          {!active && (
            <button
              disabled={![3, 4].includes(selected.length)}
              onClick={() =>
                run(async () => {
                  const f = await collage(sel!);
                  set(await send(f, false, sel!));
                  S(null);
                  T(0);
                  save(URL.createObjectURL(f), f.name);
                })
              }
            >
              <Grid2X2 />
              拼图
            </button>
          )}
          <button
            disabled={!selected.length}
            className="danger"
            onClick={() => A("trash")}
          >
            <Trash2 />
            删除
          </button>
        </>
      )}
    </>
  );
  return (
    <main className={dark ? "dark" : ""}>
      {busy && <div className="progress" />}
      {msg && <div role="status">{msg}</div>}
      <fieldset disabled={busy}>
        <header>
          <div className="logo">
            <Aperture />
            Lumen
          </div>
          <div className="flex items-center gap-2">
            {preview && <small>预览</small>}
            <button
              aria-label="切换主题"
              onClick={() => {
                theme(!dark);
                localStorage.theme = dark ? "light" : "dark";
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {s && (
              <>
                <button
                  className="avatar"
                  aria-label="管理形象"
                  onClick={() => P(true)}
                >
                  {cover ? <img src={url(cover)} alt="" /> : "L"}
                </button>
                <button
                  aria-label="退出"
                  onClick={() =>
                    run(async () => {
                      await api({ op: "logout" });
                      location.reload();
                    })
                  }
                >
                  <LogOut />
                </button>
              </>
            )}
          </div>
        </header>
        {s === undefined ? (
          <div className="empty">正在打开相册…</div>
        ) : !s ? (
          <section className="login">
            <div className="land">
              <span>01 / 01　　THE STILL SERIES</span>
              <i>Afterlight</i>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                run(async () => {
                  await api({ op: "login", ...Object.fromEntries(form) });
                  await load();
                });
              }}
            >
              <small>PRIVATE PHOTO ARCHIVE</small>
              <h1>私人写真馆</h1>
              <label>
                账号
                <input
                  name="user"
                  required
                  autoComplete="username"
                  placeholder="请输入账号"
                />
              </label>
              <label>
                密码
                <input
                  name="password"
                  required
                  type="password"
                  autoComplete="current-password"
                  placeholder="请输入密码"
                />
              </label>
              <label className="flex gap-2 items-center">
                <input name="remember" type="checkbox" defaultChecked />
                保持登录
              </label>
              <button className="solid">
                {busy ? "正在打开…" : "进入相册"}
                <ArrowRight />
              </button>
            </form>
          </section>
        ) : (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!busy && !active && !ask)
                upload(Array.from(e.dataTransfer.files), profile);
            }}
          >
            <input
              hidden
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              ref={file}
              onChange={(e) => {
                upload(Array.from(e.target.files || []), original.current);
                e.target.value = "";
              }}
            />
            <section className="hero">
              <div>
                <small>01　／　PERSONAL PORTRAIT</small>
                <h1>我的形象</h1>
                <p>{s.profile.style.replace(/[、，]/g, " · ")}</p>
                <button onClick={() => P(true)}>
                  管理形象 <ArrowUpRight />
                </button>
              </div>
              {cover && (
                <button
                  className="portrait"
                  onClick={() => {
                    if (cover.original) P(true);
                    C(cover.id);
                  }}
                >
                  <img src={url(cover)} alt={cover.title} />
                </button>
              )}
              <div className="folio">
                <i>Portraits</i>
                <small>VOL. 01</small>
              </div>
            </section>
            <nav>
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-pressed={i === tab}
                  onClick={() => {
                    T(i);
                    S(null);
                  }}
                >
                  {t}
                  <b>{groups[i].length}</b>
                </button>
              ))}
              <div className="tools">
                {tab !== 2 && (
                  <button onClick={() => choose()}>
                    <Upload />
                    上传
                  </button>
                )}
                <button className="solid" onClick={() => S(sel ? null : [])}>
                  {sel ? <X /> : <SquareCheck />}
                  {sel ? "取消" : "选择"}
                </button>
              </div>
            </nav>
            <motion.section
              className="gallery"
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {list.map((p) => (
                <article key={p.id}>
                  <button
                    className="frame"
                    aria-pressed={sel?.includes(p.id)}
                    onClick={() =>
                      sel
                        ? S(
                            sel.includes(p.id)
                              ? sel.filter((id) => id !== p.id)
                              : [...sel, p.id],
                          )
                        : C(p.id)
                    }
                  >
                    <img
                      loading="lazy"
                      width={p.width}
                      height={p.height}
                      src={url(p)}
                      alt={p.title}
                    />
                    {sel && (
                      <em>{sel.includes(p.id) ? sel.indexOf(p.id) + 1 : ""}</em>
                    )}
                  </button>
                  {!sel && !p.deleted && (
                    <button
                      className="heart"
                      aria-label="收藏"
                      onClick={() => update("favorite", [p.id])}
                    >
                      <Heart fill={p.favorite ? "currentColor" : "none"} />
                    </button>
                  )}
                  <p>{p.title}</p>
                  <small>{p.at.slice(0, 10).replaceAll("-", " . ")}</small>
                </article>
              ))}
            </motion.section>
            {!list.length && (
              <div className="empty">
                {["上传第一张作品", "还没有收藏的作品", "回收站是空的"][tab]}
              </div>
            )}
            {sel && (
              <aside>
                已选 {selected.length}
                {actions}
              </aside>
            )}
            {profile && (
              <div className="shade">
                <form
                  className="panel"
                  onSubmit={(e) => {
                    e.preventDefault();
                    update(
                      "profile",
                      [],
                      Object.fromEntries(
                        new FormData(e.currentTarget),
                      ) as Profile,
                    );
                  }}
                >
                  <button type="button" className="float-right" onClick={close}>
                    <X />
                  </button>
                  <small>PROFILE</small>
                  <h2>管理形象</h2>
                  <div className="flex justify-between items-center">
                    本人原照 · {orig.length}
                    <button type="button" onClick={() => choose(true)}>
                      <Plus />
                      添加原照
                    </button>
                  </div>
                  <div className="strip">
                    {orig.map((p) => (
                      <button key={p.id} type="button" onClick={() => C(p.id)}>
                        <img src={url(p)} alt={p.title} />
                      </button>
                    ))}
                  </div>
                  <label>
                    定妆基准
                    <select name="look" defaultValue={s.profile.look}>
                      <option value="">暂未确认</option>
                      {works.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(["style", "protect", "notes"] as const).map((k, i) => (
                    <label key={k}>
                      {["审美风格", "保留特征", "拍摄偏好"][i]}
                      <textarea
                        key={s.profile[k]}
                        rows={i + 1}
                        maxLength={4000}
                        name={k}
                        defaultValue={s.profile[k]}
                      />
                    </label>
                  ))}
                  <button className="solid">
                    <Check />
                    保存资料
                  </button>
                  <details>
                    <summary>历史版本 · {s.history.length}</summary>
                    {s.history.map((h, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => update("profile", [], h)}
                      >
                        恢复 ·{" "}
                        {photos.find((p) => p.id === h.look)?.title || h.style}
                      </button>
                    ))}
                  </details>
                </form>
              </div>
            )}
            {active && (
              <div className="shade viewer">
                <div className="flex justify-between items-center">
                  <span>{active.title}</span>
                  <button aria-label="关闭" onClick={close}>
                    <X />
                  </button>
                </div>
                <div
                  className="stage"
                  onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
                  onTouchEnd={(e) => {
                    const dx = e.changedTouches[0].clientX - touch.current;
                    if (!zoom && Math.abs(dx) > 60) move(dx < 0 ? 1 : -1);
                  }}
                >
                  <button aria-label="上一张" onClick={() => move(-1)}>
                    <ChevronLeft />
                  </button>
                  <div className={zoom ? "zoom" : ""}>
                    <img
                      onClick={() => Z(!zoom)}
                      src={url(active, false)}
                      alt={active.title}
                    />
                  </div>
                  <button aria-label="下一张" onClick={() => move(1)}>
                    <ChevronRight />
                  </button>
                </div>
                <div className="flex justify-center gap-1 flex-wrap">
                  {active.parent &&
                    photos.some(
                      (p) => p.id === active.parent && !p.deleted,
                    ) && (
                      <button
                        onClick={() => {
                          T(0);
                          C(active.parent!);
                        }}
                      >
                        上一版
                      </button>
                    )}
                  <button aria-label="缩放" onClick={() => Z(!zoom)}>
                    <ZoomIn />
                  </button>
                  {!active.original && !active.deleted && (
                    <button
                      aria-label="收藏"
                      onClick={() => update("favorite")}
                    >
                      <Heart fill={active.favorite ? "currentColor" : "none"} />
                    </button>
                  )}
                  {actions}
                </div>
              </div>
            )}
            {ask && (
              <div className="shade">
                <section className="panel">
                  <h2>
                    {ask === "purge" ? "永久删除" : "移入回收站"}{" "}
                    {selected.length} 张照片？
                  </h2>
                  <p>
                    {ask === "purge"
                      ? "原图和缩略图将从云端删除，同步设备下次联网时一并清除。此操作无法撤销。"
                      : "之后可以在回收站恢复。"}
                  </p>
                  <div className="flex justify-end mt-5">
                    <button onClick={close}>取消</button>
                    <button className="danger" onClick={() => update(ask)}>
                      {ask === "purge" ? "确认永久删除" : "确认删除"}
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </fieldset>
    </main>
  );
}
