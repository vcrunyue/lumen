export type Photo = {
  id: string;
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
export type Change = { op: string; ids: string[]; profile?: Partial<Profile> };
export function change(s: Album, { op, ids, profile }: Change) {
  const rows = ids.map((id) => s.photos.find((p) => p.id === id));
  if (rows.some((p) => !p) || (!rows.length && op !== "profile"))
    throw new Problem("照片不存在");
  if (op === "profile" && profile) {
    const next = { ...s.profile };
    for (const k of Object.keys(next) as (keyof Profile)[]) {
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
    s.history.unshift(s.profile);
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
