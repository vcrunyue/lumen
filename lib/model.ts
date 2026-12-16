export type Photo = {
  id: string;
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
  op: string;
  ids: string[];
  meta?: Partial<Pick<Photo, "title" | "note" | "tags" | "series">>;
  profile?: Partial<Profile>;
};
export function change(s: Album, { op, ids, profile, meta }: Change) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length)
    throw new Problem("选择无效");
  const rows = ids.map((id) => s.photos.find((p) => p.id === id));
  if (rows.some((p) => !p) || (!rows.length && op !== "profile"))
    throw new Problem("照片不存在");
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
