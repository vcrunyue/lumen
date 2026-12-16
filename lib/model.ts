export const kinds = ["场景", "服饰", "动作"] as const;
export type Kind = (typeof kinds)[number];
export type Collection = { id: string; name: string; cover?: string };
export type Photo = {
  id: string;
  inspiration?: Kind;
  collection?: string;
  hiddenHistory?: boolean;
  creation?: string;
  note?: string;
  tags?: string[];
  title: string;
  path: string;
  thumb: string;
  hash: string;
  at: string;
  original: boolean;
  favorite: boolean;
  deleted: boolean;
  parent?: string;
  series?: string;
  members?: string[];
  width: number;
  height: number;
};
export type Profile = {
  savedAt?: string;
  style: string;
  notes: string;
  protect: string;
  look: string;
};
export type Album = {
  collections?: Collection[];
  seriesNames?: Record<string, string>;
  inspirations?: Photo[];
  revision: number;
  photos: Photo[];
  profile: Profile;
  history: Profile[];
  deleted: string[];
  pending: string[];
};
export const empty = (): Album => ({
  revision: 0,
  photos: [],
  profile: {
    style: "清冷、干净、耐看、自然真实",
    notes: "",
    protect: "",
    look: "",
  },
  history: [],
  deleted: [],
  pending: [],
});
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export type Change = {
  collection?: string;
  name?: string;
  op: string;
  ids: string[];
  meta?: Partial<Pick<Photo, "title" | "note" | "tags" | "series">>;
  profile?: Partial<Profile>;
};
export function change(
  s: Album,
  { op, ids, profile, meta, collection, name }: Change,
) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length)
    throw new Problem("选择无效");
  const title = () => {
    if (typeof name !== "string" || !name.trim() || name.length > 64)
      throw new Problem("名称需为 1–64 个字符");
    return name.trim();
  };
  if (op === "forgetProfile") {
    if (!ids.length || ids.some((i) => !/^\d+$/.test(i) || !s.history[+i]))
      throw new Problem("无效历史记录");
    s.history = s.history.filter((_, i) => !ids.includes(String(i)));
    return;
  }
  const collections = s.collections || [],
    folder = collections.find((f) => f.id === collection);
  if (op === "newCollection") {
    s.collections = [
      ...collections,
      { id: crypto.randomUUID(), name: title() },
    ];
    return;
  }
  if (op === "dropCollection" || op === "renameCollection") {
    if (!folder) throw new Problem("作品集不存在");
    if (op === "renameCollection") folder.name = title();
    else {
      s.collections = collections.filter((f) => f !== folder);
      for (const p of s.photos)
        if (p.collection === collection) delete p.collection;
    }
    return;
  }
  const all = s.photos.concat(s.inspirations || []);
  const rows = ids.map((id) => all.find((p) => p.id === id));
  if (rows.some((p) => !p) || (!rows.length && op !== "profile"))
    throw new Problem("照片不存在");
  if (op === "seriesName") {
    const key = rows[0]?.series;
    if (!key || rows.length !== 1) throw new Problem("系列不存在");
    s.seriesNames = { ...s.seriesNames, [key]: title() };
    return;
  }
  if (op === "move" || op === "cover") {
    if (
      (collection && !folder) ||
      rows.some((x) => x!.deleted || x!.original || x!.inspiration)
    )
      throw new Problem("仅支持有效作品");
    if (op === "cover") {
      if (!folder || rows.length !== 1 || rows[0]?.collection !== collection)
        throw new Problem("请先加入作品集");
      folder.cover = ids[0];
    } else
      for (const p of rows as Photo[]) {
        for (const f of collections)
          if (f.cover === p.id && f !== folder) delete f.cover;
        p.collection = folder?.id;
      }
    return;
  }
  if (op === "forgetVersions") {
    for (const p of rows as Photo[]) p.hiddenHistory = true;
    return;
  }
  if (op === "meta") {
    const p = rows[0];
    if (
      !p ||
      p.deleted ||
      rows.length !== 1 ||
      !meta ||
      typeof meta !== "object" ||
      Array.isArray(meta)
    )
      throw new Problem("请选择一张未删除照片");
    const patch: Change["meta"] = {};
    for (const k of ["title", "note", "series"] as const) {
      const value = meta[k];
      if (value === undefined) continue;
      if (
        typeof value !== "string" ||
        value.length > { title: 120, note: 1000, series: 64 }[k] ||
        (k === "title" && !value.trim())
      )
        throw new Problem("标题、备注或系列长度无效");
      patch[k] = k === "note" ? value : value.trim();
    }
    if (meta.tags !== undefined) {
      if (
        !Array.isArray(meta.tags) ||
        meta.tags.some((t) => typeof t !== "string" || t.trim().length > 24)
      )
        throw new Problem("单个标签最多 24 字符");
      patch.tags = [...new Set(meta.tags.map((t) => t.trim()).filter(Boolean))];
      if (patch.tags.length > 12) throw new Problem("最多添加 12 个标签");
    }
    if (!Object.keys(patch).length) throw new Problem("缺少修改内容");
    Object.assign(p, patch);
    return;
  }
  if (op === "profile" && !profile) throw new Problem("缺少形象资料");
  if (op === "profile" && profile) {
    const next = { ...s.profile };
    for (const k of ["style", "look", "protect", "notes"] as const) {
      const v = profile[k];
      if (v !== undefined) {
        if (typeof v !== "string" || v.length > 4000)
          throw new Problem("资料格式有误");
        next[k] = v;
      }
    }
    if (
      next.look &&
      !s.photos.some((p) => p.id === next.look && !p.deleted && !p.original)
    )
      throw new Problem("请选择有效作品");
    if (
      (["style", "look", "protect", "notes"] as const).every(
        (k) => s.profile[k] === next[k],
      )
    )
      return false;
    s.history.unshift({ ...s.profile, savedAt: new Date().toISOString() });
    s.history = s.history.slice(0, 30);
    s.profile = next;
    return;
  }
  for (const p of rows as Photo[]) {
    if (op === "favorite" && !p.deleted && !p.original)
      p.favorite = !p.favorite;
    else if (op === "trash" && !p.deleted) {
      if (p.id === s.profile.look)
        throw new Problem("请先在形象管理中解除定妆关联");
      p.deleted = true;
    } else if (op === "restore" && p.deleted) p.deleted = false;
    else if (op === "purge" && p.deleted) {
      if (p.id === s.profile.look) throw new Problem("请先解除定妆关联");
      s.photos = s.photos.filter((x) => x !== p);
      s.inspirations = s.inspirations?.filter((x) => x !== p);
      for (const f of collections) if (f.cover === p.id) delete f.cover;
      s.deleted.push(p.hash);
      s.pending.push(p.path, p.thumb);
      s.history = s.history.filter((x) => x.look !== p.id);
      for (const x of s.photos) {
        if (x.parent === p.id) delete x.parent;
        x.members = x.members?.filter((m) => m !== p.id);
      }
    } else throw new Problem("当前状态无法执行该操作");
  }
}
