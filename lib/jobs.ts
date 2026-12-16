import { unstable_cache, revalidateTag } from "next/cache";
import { mock, documentAt, write, load } from "./storage";
import {
  busy,
  checkRefs,
  submit,
  command,
  type Queue,
  type Job,
} from "./creation";
import { Problem } from "./model";
const key = "lumen/creations/jobs/index.json";
const open = (edit: boolean) =>
  documentAt<Queue>(key, { jobs: [], seen: 0, paused: false }, edit);
// Only cache an idle flag. All claim decisions use fresh data and a conditional write.
const idle = unstable_cache(
  async () => {
    const q = (await open(false)).state;
    return (
      !q.paused &&
      Date.now() - q.seen < 3600000 &&
      !q.jobs.some((j) => j.status === "waiting" || busy(j))
    );
  },
  ["lumen-worker-idle"],
  { revalidate: 900, tags: ["lumen-queue"] },
);
async function persist(doc: Awaited<ReturnType<typeof open>>) {
  try {
    await write(
      key,
      Buffer.from(JSON.stringify(doc.state)),
      "application/json",
      doc.etag,
    );
  } catch (e) {
    if ((await open(false)).etag !== doc.etag)
      throw new Problem("创作状态已变化，请重试", 409);
    throw e;
  }
  if (!mock) revalidateTag("lumen-queue", { expire: 0 });
}
function claimed(q: Queue, token: string | null) {
  const j = q.jobs.find((j) => busy(j) && token && j.token === token);
  if (!j) throw new Problem("任务已失效", 403);
  return j;
}
export async function activeJob(token: string | null) {
  return claimed((await open(false)).state, token);
}
function publicQueue(q: Queue) {
  return { ...q, jobs: q.jobs.map(({ token, inputs, ...j }) => j) };
}
export async function studioCommand(
  b: Record<string, any>,
  isWorker: boolean,
  token: string | null,
) {
  const now = Date.now(),
    op = b.action;
  if (!isWorker) {
    const doc = await open(op !== "list"),
      q = doc.state;
    if (op === "list") return publicQueue(q);
    let thread;
    if (op === "retry") {
      const j = q.jobs.find((x) => x.id === b.ids?.[0]);
      if (j) {
        const a = (await load(false)).state;
        checkRefs(a, j);
        const saved = a.photos.find((p) => p.creation === j.id);
        if (saved && j.status === "failed") {
          j.result = saved.id;
          j.status = "done";
          delete j.error;
          await persist(doc);
          return publicQueue(q);
        }
      }
    }
    if (op === "submit")
      thread = submit(q, (await load(false)).state, b.request);
    else if (["forget", "cancel", "retry"].includes(op)) command(q, op, b.ids);
    else throw new Problem("请求无效");
    await persist(doc);
    return { ...publicQueue(q), thread };
  }
  if (op === "claim") {
    if (!mock && !b.paused && (await idle())) return {};
    const peek = (await open(false)).state;
    if (
      (b.paused || !peek.jobs.some((j) => j.status === "waiting" || busy(j))) &&
      now - peek.seen < 3600000 &&
      peek.paused === !!b.paused
    )
      return {};
  }
  const doc = await open(true),
    q = doc.state;
  q.seen = now;
  if (op === "claim") {
    q.paused = !!b.paused;
    const old = q.jobs.find(busy);
    if (old) {
      if (now - old.updated > 25 * 60000) {
        old.status = "failed";
        old.error = "任务中断，请检查作品后再重试";
      } else {
        if (now - (await open(false)).state.seen > 600000) await persist(doc);
        return {};
      }
    }
    const j = q.jobs.find((j) => j.status === "waiting");
    if (q.paused || !j) {
      await persist(doc);
      return {};
    }
    const album = (await load(false)).state;
    try {
      checkRefs(album, j);
      const originals = album.photos.filter((p) => p.original && !p.deleted);
      if (!originals.length) throw new Problem("缺少原照");
      // Attach first and last originals plus one different angle when available.
      const selected = [
        ...new Set([
          originals.at(-1)!,
          originals[0],
          originals[Math.floor(originals.length / 2)],
          ...originals,
        ]),
      ].slice(0, 6);
      const look = album.photos.find(
        (p) => p.id === album.profile.look && !p.deleted,
      )?.id;
      const first = q.jobs.find(
        (x) => x.thread === j.thread && x.at === j.at && x.position === 1,
      );
      const anchor =
        j.parent ||
        (j.position > 1 &&
        album.photos.some((p) => p.id === first?.result && !p.deleted)
          ? first?.result
          : undefined);
      j.inputs = [
        ...selected.map((p) => p.id),
        look || "",
        ...j.refs,
        anchor || "",
      ];
      j.status = "analysis";
      j.token = crypto.randomUUID();
      j.updated = now;
    } catch (e) {
      j.status = "failed";
      j.error = e instanceof Problem ? e.message : "无法读取素材";
      await persist(doc);
      return {};
    }
    const context: string[] = [];
    let previous = j.parent;
    for (const earlier of [...q.jobs].reverse())
      if (
        previous &&
        earlier.result === previous &&
        earlier.thread === j.thread
      ) {
        context.unshift(earlier.prompt);
        previous = earlier.parent;
        if (context.length >= 6) break;
      }
    await persist(doc);
    return { job: j, profile: album.profile, context };
  }
  if (op !== "progress") throw new Problem("无效操作");
  const j = claimed(q, token);
  if (b.status === "done") {
    const p = (await load(false)).state.photos.find((x) => x.creation === j.id);
    if (!p) throw new Problem("作品尚未保存");
    j.result = p.id;
  } else if (b.status === "failed")
    j.error = String(b.error || "生成中断").slice(0, 160);
  else if (!["generating", "upload"].includes(b.status))
    throw new Problem("无效进度");
  j.status = b.status;
  j.updated = now;
  if (!busy(j)) {
    delete j.inputs;
    delete j.token;
  }
  await persist(doc);
  return { ok: true };
}
