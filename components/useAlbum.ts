import { useEffect, useRef, useState, useCallback } from "react";
import { api, send, type Options } from "../lib/upload";
import type { Album, Photo, Change } from "../lib/model";
import { download } from "../lib/media";
export function useKeys(fn: (e: KeyboardEvent) => void, enabled = true) {
  const handler = useRef(fn);
  handler.current = fn;
  useEffect(() => {
    if (!enabled) return;
    function listener(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        (e.target as HTMLElement)?.closest?.(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      handler.current(e);
    }
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [enabled]);
}
export type Studio = ReturnType<typeof useAlbum>;
export function useAlbum() {
  const [album, set] = useState<Album | null>(),
    [message, tell] = useState(""),
    [query, search] = useState(""),
    [tab, tabTo] = useState(0),
    [type, filter] = useState(0),
    [oldest, sort] = useState(false),
    [stack, group] = useState(false),
    [selection, select] = useState<string[] | null>(null),
    [profile, manage] = useState(false),
    [viewer, view] = useState<{ id: string; ids: string[] }>(),
    [editor, edit] = useState<Photo>(),
    [collage, compose] = useState<Photo[]>(),
    [ask, confirm] = useState<Photo[]>(),
    [downloading, down] = useState(false),
    [saving, save] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    revision = useRef(-1),
    locked = useRef(false);
  const accept = useCallback((a: Album) => {
    if (a.revision >= revision.current) {
      revision.current = a.revision;
      set(a);
    }
  }, []);
  const load = useCallback(async () => {
    const a = await api();
    accept(a);
    if (a.pending.length) accept(await api({ op: "clean" }));
  }, [accept]);
  function report(e: unknown) {
    const err = e as Error & { status?: number };
    tell(err.message || "请重试");
    if (err.status === 401 && album) location.reload();
    if ([409, 503].includes(err.status || 0))
      load().catch(() => tell("请刷新后重试"));
  }
  useEffect(() => {
    load().catch((e) => {
      if (e.status !== 401) tell("无法读取图库");
      set(null);
    });
  }, [load]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => tell(""), 3500);
      return () => clearTimeout(t);
    }
  }, [message]);
  useEffect(() => {
    if (viewer && !album?.photos.some(p=>p.id===viewer.id)) view(undefined);
  }, [album, viewer]);
  const modal = !!(viewer || profile || editor || collage || ask);
  useEffect(() => {
    document.body.style.overflow = modal ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [modal]);
  useEffect(() => {
    if (!album || modal || selection) return;
    function refresh() {
      if (!document.hidden) load().catch(report);
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [album, modal, selection, load]);
  const photos = [...(album?.photos || [])].sort(
      (a, b) => Date.parse(b.at) - Date.parse(a.at),
    ),
    works = photos.filter((p) => !p.deleted && !p.original),
    originals = photos.filter((p) => !p.deleted && p.original),
    favorites = works.filter((p) => p.favorite),
    groups = [works, favorites, photos.filter((p) => p.deleted)];
  const cover =
    works.find((p) => p.id === album?.profile.look) ||
    favorites[0] ||
    works[0] ||
    originals[0];
  const list = groups[tab].filter(
    (p) =>
      (tab || !type || (type === 1 ? p.parent : p.members?.length)) &&
      [p.title, p.note, p.series, ...(p.tags || [])]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (oldest) list.reverse();
  const byId = (id: string) => photos.find((p) => p.id === id);
  const resolve = (ids: string[]) =>
    ids.map(byId).filter((p): p is Photo => !!p);
  const chosen = resolve(selection || []),
    active = viewer && byId(viewer.id);
  function switchTab(i: number) {
    tabTo(i);
    filter(0);
    select(null);
  }
  function home() {
    switchTab(0);
    search("");
    sort(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function open(p: Photo, items: Photo[] = list) {
    view({ id: p.id, ids: items.map((x) => x.id) });
  }
  async function update(body: Change) {
    if (locked.current) {
      tell("正在保存，请稍后重试");
      return false;
    }
    locked.current = true;
    save(true);
    try {
      accept(await api({ ...body, revision: album?.revision }));
      return true;
    } catch (e) {
      report(e);
      return false;
    } finally {
      save(false);
      locked.current = false;
    }
  }
  async function remove(items: Photo[], restore = false) {
    const op = restore ? "restore" : items[0].deleted ? "purge" : "trash";
    if (await update({ op, ids: items.map((p) => p.id) })) {
      confirm(undefined);
      view(undefined);
      select(null);
      tell(
        restore
          ? items.every((p) => p.original)
            ? "已恢复至管理形象 · 本人原照"
            : items.every((p) => !p.original)
              ? "已恢复至作品集"
              : "已恢复至作品集和本人原照"
          : op === "purge"
            ? "已永久删除"
            : "已移入回收站",
      );
    }
  }
  async function exportPhotos(items: Photo[]) {
    down(true);
    try {
      await download(items);
    } catch (e) {
      report(e);
    } finally {
      down(false);
    }
  }
  async function create(file: File, options: Options) {
    const next = await send(file, options);
    accept(next);
    edit(undefined);
    compose(undefined);
    select(null);
    switchTab(0);
    search("");
    open(
      next.photos[0],
      next.photos.filter((p) => !p.original && !p.deleted),
    );
    tell("已保存到作品集");
  }
  useKeys((e) => {
    if (ask && e.key === "Escape") {
      confirm(undefined);
      return;
    }
    if (modal) return;
    if (e.key === "/") {
      e.preventDefault();
      document.querySelector<HTMLInputElement>("#search")?.focus();
    }
    if (e.key === "Escape") select(null);
  });
  return {
    album,
    message,
    tell,
    load,
    report,
    accept,
    query,
    search,
    tab,
    switchTab,
    type,
    filter,
    oldest,
    sort,
    stack,
    group,
    selection,
    select,
    chosen,
    profile,
    manage,
    viewer,
    view,
    editor,
    edit,
    collage,
    compose,
    ask,
    confirm,
    downloading,
    saving,
    input,
    photos,
    works,
    originals,
    groups,
    cover,
    list,
    byId,
    resolve,
    active,
    open,
    home,
    update,
    remove,
    exportPhotos,
    create,
  };
}
