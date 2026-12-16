import { put } from "@vercel/blob/client";
import { createHash, randomUUID } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  renameSync,
  unlinkSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
const root = fileURLToPath(new URL("../.private/", import.meta.url)),
  cfg = JSON.parse(readFileSync(join(root, "sync.json")));
if (new URL(cfg.origin).protocol !== "https:" || !cfg.key)
  throw Error("同步配置有误");
const base = cfg.origin + "/api";
const [op, ...args] = process.argv.slice(2);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const path = (name) => join(root, name);
const write = (name, a) => {
  writeFileSync(path(name + ".tmp"), JSON.stringify(a));
  renameSync(path(name + ".tmp"), path(name));
};
const read = (name) => JSON.parse(readFileSync(path(name)));
const option = (k) =>
  args.includes("--" + k) ? args[args.indexOf("--" + k) + 1] : undefined;
const cache = (p) => path("cache/" + p.hash + "." + p.path.split(".").pop());
for (const name of ["cache", "queue", "tickets"])
  mkdirSync(path(name), { recursive: true });
async function api(body, query = "") {
  const r = await fetch(base + query, {
    method: body ? "POST" : "GET",
    headers: { "X-Lumen": "1", Authorization: "Bearer " + cfg.key },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok)
    throw Error("Lumen " + r.status + " " + (await r.text()).slice(0, 80));
  return query ? Buffer.from(await r.arrayBuffer()) : r.json();
}
async function send(s, b, info, queue) {
  const hash = sha(b);
  if (s.deleted.includes(hash)) return s;
  if (s.photos.some((p) => p.hash === hash)) return s;
  const { format } = await sharp(b).metadata(),
    type = "image/" + format;
  const receipt = "queue/" + hash + ".stage";
  let stage = info.stage || (existsSync(path(receipt)) ? read(receipt) : null);
  if (!stage) {
    const { token, path } = await api({
      op: "ticket",
      type,
      original: info.original,
    });
    await put(path, b, { token, access: "private", contentType: type });
    stage = path;
    write(receipt, path);
    if (queue) write(queue, { ...info, stage });
  }
  let next;
  for (let i = 0; i < 5; i++) {
    try {
      next = await api({ ...info, op: "add", path: stage });
      break;
    } catch (e) {
      if (i === 4 || e.message.includes("422")) throw e;
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
  }
  if (existsSync(path(receipt))) unlinkSync(path(receipt));
  const p = next.photos.find((x) => x.hash === hash);
  if (!p) throw Error("哈希不匹配");
  writeFileSync(cache(p), b);
  return next;
}
function capture() {
  const tid = process.env.CODEX_THREAD_ID;
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(tid))
    throw Error("需要本对话成片路径");
  const dir = join(
    process.env.CODEX_HOME || join(homedir(), ".codex"),
    "generated_images",
    tid,
  );
  const names = existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((x) => x.isFile() && /^exec-[a-f0-9-]{36}\.png$/.test(x.name))
        .map((x) => x.name)
    : [];
  return { dir, tid, names };
}
function enqueue(b, meta) {
  const hash = sha(b);
  writeFileSync(path("queue/" + hash + ".bin"), b);
  write("queue/" + hash + ".json", meta);
}
async function drain(s) {
  for (const name of readdirSync(path("queue")).filter((n) =>
    n.endsWith(".json"),
  )) {
    const file = "queue/" + name,
      bin = path(file.replace(".json", ".bin"));
    if (existsSync(bin)) s = await send(s, readFileSync(bin), read(file), file);
    if (existsSync(bin)) unlinkSync(bin);
    unlinkSync(path(file));
  }
  return s;
}
async function main() {
  if (op === "begin") {
    const id = randomUUID();
    write("tickets/" + id, capture());
    return { ticket: id };
  }
  if (["archive", "finish", "original"].includes(op)) {
    let file = args[0];
    if (op === "finish") {
      if (!/^[a-f0-9-]{36}$/.test(file)) throw Error("票号无效");
      const old = read("tickets/" + file),
        now = capture(),
        delta = now.names.filter((n) => !old.names.includes(n));
      if (old.tid !== now.tid || delta.length !== 1)
        throw Error("请使用明确的成片路径");
      file = join(now.dir, delta[0]);
    }
    enqueue(readFileSync(file), {
      original: op === "original",
      title: option("title") || "写真",
      parent: option("parent"),
    });
  }
  let s;
  try {
    s = await api();
    if (s.mock) throw Error("错误环境");
    s = await drain(s);
  } catch (e) {
    if (
      op !== "show" ||
      !existsSync(path("index.json")) ||
      e.message.includes("401")
    )
      throw e;
    console.error("离线档案，待同步作品稍后重试");
    s = read("index.json");
  }
  if (op === "migrate") {
    const source = read("migration.json"),
      map = {};
    for (const item of source.items) {
      const b = readFileSync(item.file);
      s = await send(s, b, { ...item.meta, parent: map[item.parent] });
      map[item.id] = s.photos.find((p) => p.hash === sha(b))?.id;
      console.log(Object.keys(map).length, !!map[item.id]);
    }
    if (!s.profile.notes)
      s = await api({
        op: "profile",
        ids: [],
        revision: s.revision,
        profile: source.profile,
      });
  }
  if (op === "grid") {
    if (![3, 4].includes(args.length) || new Set(args).size !== args.length)
      throw Error("请选择三或四张");
    const cols = args.length === 3 ? 3 : 2,
      inputs = [];
    for (const [i, id] of args.entries()) {
      const p = s.photos.find((x) => x.id === id && !x.deleted);
      if (!p) throw Error("请选择有效作品");
      inputs.push({
        input: await sharp(cache(p))
          .rotate()
          .resize(1024, 1280)
          .png()
          .toBuffer(),
        left: (i % cols) * 1034,
        top: Math.floor(i / cols) * 1290,
      });
    }
    enqueue(
      await sharp({
        create: {
          width: cols * 1034 - 10,
          height: (args.length / cols) * 1290 - 10,
          channels: 3,
          background: "white",
        },
      })
        .composite(inputs)
        .png()
        .toBuffer(),
      { title: args.length + " 宫格", members: args },
    );
    s = await drain(s);
  }
  if (
    op === "favorite" &&
    s.photos.find((p) => p.id === args[0])?.favorite !== !args.includes("--off")
  )
    s = await api({ op, ids: [args[0]], revision: s.revision });
  if (op === "preferences" || op === "confirm")
    s = await api({
      op: "profile",
      profile:
        op === "confirm"
          ? { look: args[0] }
          : {
              style: option("style"),
              notes: option("notes"),
              protect: option("protect"),
            },
      ids: [],
      revision: s.revision,
    });
  for (const f of readdirSync(path("cache")))
    if (
      s.deleted.includes(f.split(".")[0]) &&
      /^[0-9a-f]{64}\.(jpeg|png|webp)$/.test(f)
    )
      unlinkSync(path("cache/" + f));
  write("index.json", s);
  const active = s.photos.filter((p) => !p.deleted);
  for (const p of active) {
    if (!existsSync(cache(p)) || op === "verify") {
      const b = await api(null, "?id=" + p.id);
      if (sha(b) !== p.hash) throw Error("文件校验失败");
      writeFileSync(cache(p), b);
      if (op === "verify") {
        await sharp(await api(null, "?id=" + p.id + "&thumb")).metadata();
        console.log("Verified", p.id);
      }
    }
  }
  const info = (p) =>
    p
      ? {
          id: p.id,
          title: p.title,
          file: cache(p),
          parent: p.parent,
          favorite: p.favorite,
        }
      : null;
  if (op === "verify" || op === "migrate")
    return { count: active.length, revision: s.revision };
  return {
    ...s.profile,
    originalFiles: active
      .filter((p) => p.original)
      .reverse()
      .map(cache),
    approved: info(active.find((p) => p.id === s.profile.look)),
    recent: active.filter((p) => !p.original).map(info),
  };
}
main()
  .then((x) => console.log(JSON.stringify(x, null, 2)))
  .catch((e) => {
    console.error(e.message, e.cause?.code || "");
    process.exitCode = 1;
  });
