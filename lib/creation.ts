import { kinds, Problem, type Album } from "./model";
export const labels = {
  waiting: "已加入创作",
  analysis: "正在分析参考照片",
  generating: "正在生成写真",
  upload: "正在保存作品",
  done: "已完成",
  failed: "生成失败",
  cancelled: "已取消",
};
export type Status = keyof typeof labels;
export type Job = {
  id: string;
  thread: string;
  at: number;
  updated: number;
  prompt: string;
  refs: string[];
  strength: number[];
  parent?: string;
  result?: string;
  error?: string;
  status: Status;
  position: number;
  total: number;
  inputs?: string[];
  token?: string;
};
export type Queue = { jobs: Job[]; seen: number; paused: boolean };
export const busy = (j: Job) =>
  ["analysis", "generating", "upload"].includes(j.status);
export function checkRefs(album: Album, j: Pick<Job, "refs" | "parent">) {
  if (
    !Array.isArray(j.refs) ||
    j.refs.length !== 3 ||
    j.refs.some(
      (id) =>
        typeof id !== "string" ||
        (id && !album.inspirations?.some((p) => p.id === id && !p.deleted)),
    )
  )
    throw new Problem("参考图已移除，请重新选择");
  if (
    j.parent &&
    !album.photos.some((p) => p.id === j.parent && !p.original && !p.deleted)
  )
    throw new Problem("上一版已移除，请重新选择");
}
export function submit(
  q: Queue,
  album: Album,
  b: {
    prompt: string;
    refs: string[];
    strength: number[];
    parent?: string;
    thread?: string;
    total: number;
  },
) {
  if (!b || typeof b !== "object") throw new Problem("缺少创作参数");
  const { prompt, refs, strength, parent, total } = b;
  if (
    typeof prompt !== "string" ||
    prompt.length > 1800 ||
    !Array.isArray(strength) ||
    strength.length !== 4 ||
    strength.some((n) => !Number.isInteger(n) || n < 0 || n > 100) ||
    ![1, 2, 3, 4].includes(total)
  )
    throw new Problem("创作设置无效");
  checkRefs(album, b);
  if (!prompt.trim() && !refs.some(Boolean) && !parent)
    throw new Problem("请添加参考图或描述");
  if (!album.photos.some((p) => p.original && !p.deleted))
    throw new Problem("请先添加本人原照");
  if (
    q.jobs.filter((j) => busy(j) || j.status === "waiting").length + total >
    8
  )
    throw new Problem("等待中的创作太多，请稍后提交");
  const thread = b.thread || crypto.randomUUID();
  if (b.thread && !q.jobs.some((j) => j.thread === thread))
    throw new Problem("对话已删除");
  if (
    q.jobs.some(
      (j) => j.thread === thread && (busy(j) || j.status === "waiting"),
    )
  )
    throw new Problem("请等待本轮完成");
  const at = Date.now();
  for (let n = 1; n <= total; n++)
    q.jobs.push({
      id: crypto.randomUUID(),
      at,
      thread,
      prompt: prompt.trim(),
      refs,
      strength,
      parent,
      total,
      position: n,
      status: "waiting",
      updated: at,
    });
  return thread;
}
export function command(q: Queue, op: string, ids: string[]) {
  if (!Array.isArray(ids) || !ids.length) throw new Problem("缺少记录");
  if (op === "forget") {
    if (
      q.jobs.some(
        (j) => ids.includes(j.thread) && (busy(j) || j.status === "waiting"),
      )
    )
      throw new Problem("请先取消或完成任务");
    q.jobs = q.jobs.filter((j) => !ids.includes(j.thread));
    return;
  }
  const j = q.jobs.find((j) => j.id === ids[0]);
  if (!j) throw new Problem("任务不存在");
  if (op === "cancel" && j.status === "waiting") j.status = "cancelled";
  else if (op === "retry" && j.status === "failed") {
    if (
      q.jobs.some(
        (other) =>
          other.thread === j.thread &&
          (busy(other) || other.status === "waiting"),
      )
    )
      throw new Problem("请等待本轮结束");
    j.status = "waiting";
    delete j.error;
  } else throw new Problem("状态已变更，请刷新");
  j.updated = Date.now();
}
export const refNames = [...kinds];
