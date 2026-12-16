import { NextRequest, NextResponse } from "next/server";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { authorize, login, sync, worker } from "../../lib/auth";
import { activeJob, studioCommand } from "../../lib/jobs";
import { change, Problem, kinds } from "../../lib/model";
import {
  mock,
  read,
  load,
  write,
  save,
  clean,
  remove,
  bytes,
  digest,
} from "../../lib/storage";
export const maxDuration = 60;
const limit = 32 * 1024 * 1024;
const types = ["image/jpeg", "image/png", "image/webp"];
const json = (obj: unknown, status = 200) =>
  NextResponse.json(obj, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const error = (e: unknown) => {
  if (e instanceof Problem) return json({ error: e.message }, e.status);
  console.error(
    e instanceof Error
      ? [
          e.name,
          e.message
            .replace(/https?:\S+|[\w.=-]{24,}/g, "[private]")
            .slice(0, 180),
          e.stack?.split("\n")[1]?.slice(0, 125),
        ]
      : "Error",
  );
  return json({ error: "存储暂时不可用，请重试" }, 503);
};
export async function GET(r: NextRequest) {
  try {
    const q = r.nextUrl.searchParams;
    if (worker(r)) {
      const j = await activeJob(r.headers.get("x-job"));
      if (!q.get("id") || !j.inputs?.includes(q.get("id")!))
        throw new Problem("无权读取", 403);
    } else authorize(r);
    const { state } = await load(false);
    if (q.has("id")) {
      const p = state.photos
        .concat(state.inspirations || [])
        .find((x) => x.id === q.get("id") && (!worker(r) || !x.deleted));
      if (!p) throw new Problem("照片不存在", 404);
      const thumb = q.has("thumb");
      const image = await read(thumb ? p.thumb : p.path);
      if (!image) throw new Problem("文件不可用", 404);
      const ext = thumb ? "webp" : p.path.split(".").pop();
      return new Response(image.stream, {
        headers: {
          "Content-Type": "image/" + ext,
          "Cache-Control": "private, max-age=31536000, immutable",
          "Content-Disposition":
            (q.has("download") ? "attachment" : "inline") +
            '; filename="Lumen-' +
            p.id +
            "." +
            ext +
            '"',
        },
      });
    }
    return json({ ...state, mock });
  } catch (e) {
    return error(e);
  }
}
export async function POST(r: NextRequest) {
  try {
    if (r.headers.get("x-lumen") !== "1") throw new Problem("无效请求", 403);
    if (mock && r.nextUrl.searchParams.has("stage")) {
      if (worker(r)) await activeJob(r.headers.get("x-job"));
      else authorize(r);
      const path = r.nextUrl.searchParams.get("stage")!;
      if (
        !/^lumen\/(profile\/originals|gallery\/photos|inspirations\/images)\/[a-f0-9-]{36}\.(png|jpeg|webp)$/.test(
          path,
        )
      )
        throw new Problem("路径无效");
      await write(path, Buffer.from(await r.arrayBuffer()), "image/png");
      return json({});
    }
    const b = await r.json();
    if (b.op === "login") return login(r, b.user, b.password, b.remember);
    if (b.op === "logout") {
      const res = json({});
      res.cookies.delete("lumen");
      res.headers.set("Clear-Site-Data", '"cache"');
      return res;
    }
    const machine = worker(r),
      token = r.headers.get("x-job");
    if (!machine) authorize(r);
    if (b.op === "studio") {
      if (sync(r)) throw new Problem("请在创作室操作", 403);
      return json(await studioCommand(b, machine, token));
    }
    const job = machine ? await activeJob(token) : undefined;
    if (
      machine &&
      (!["ticket", "add"].includes(b.op) ||
        b.original ||
        b.inspiration ||
        b.force ||
        job?.status !== "upload")
    )
      throw new Problem("无权操作", 403);
    if (b.inspiration && !kinds.includes(b.inspiration))
      throw new Problem("无效分类");
    if (
      sync(r) &&
      [
        "trash",
        "purge",
        "restore",
        "dropCollection",
        "forgetVersions",
        "forgetProfile",
      ].includes(b.op)
    )
      throw new Problem("请在图库操作", 403);
    if (b.op === "ticket") {
      if (!types.includes(b.type))
        throw new Problem("请使用 JPEG、PNG 或 WebP");
      const path =
        "lumen/" +
        (b.inspiration
          ? "inspirations/images/"
          : b.original
            ? "profile/originals/"
            : "gallery/photos/") +
        randomUUID() +
        "." +
        b.type.slice(6);
      return json({
        path,
        mock,
        token: mock
          ? ""
          : await generateClientTokenFromReadWriteToken({
              pathname: path,
              allowedContentTypes: [b.type],
              maximumSizeInBytes: limit,
              validUntil: Date.now() + 600000,
              addRandomSuffix: false,
              allowOverwrite: false,
            }),
      });
    }
    const doc = await load(),
      s = doc.state;
    if (b.op === "clean") {
      await clean();
      return json((await load()).state);
    }
    if (b.op === "add") {
      const path = String(b.path);
      if (
        !/^lumen\/(profile\/originals|gallery\/photos|inspirations\/images)\/[a-f0-9-]{36}\.(png|jpeg|webp)$/.test(
          path,
        )
      )
        throw new Problem("文件路径无效");
      const inspiration = path.includes("/inspirations/");
      if (
        inspiration !== !!b.inspiration ||
        (machine && !path.startsWith("lumen/gallery/photos/"))
      )
        throw new Problem("路径分类有误");
      const rows = inspiration ? (s.inspirations ??= []) : s.photos;
      const existing = job && s.photos.find((p) => p.creation === job.id);
      if (existing) return json({ id: existing.id });
      if (rows.some((p) => p.path === path)) {
        if (machine) throw new Problem("重复文件");
        return json(s);
      }
      const raw = await bytes(path),
        hash = digest(raw);
      if (s.photos.concat(s.inspirations || []).some((p) => p.hash === hash)) {
        await remove([path]);
        return json({ error: "该照片已在相册中", code: "DUPLICATE" }, 422);
      }
      if (s.deleted.includes(hash)) {
        if (b.force !== true) {
          await remove([path]);
          return json(
            {
              error: "该照片曾被永久删除，是否重新上传？",
              code: "PREVIOUSLY_DELETED",
            },
            422,
          );
        }
        s.deleted = s.deleted.filter((x) => x !== hash);
      }
      const img = sharp(raw, { limitInputPixels: 60000000 });
      let meta, small;
      try {
        meta = await img.metadata();
        if (!path.endsWith("." + meta.format) || raw.length > limit)
          throw Error();
        small = await img
          .rotate()
          .resize({
            width: 860,
            height: 1100,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 84 })
          .toBuffer();
      } catch {
        await remove([path]);
        throw new Problem("照片格式或大小不支持");
      }
      const id = path.split("/").pop()!.split(".")[0];
      const thumb =
        (inspiration
          ? "lumen/inspirations/thumbnails/"
          : "lumen/gallery/thumbnails/") +
        id +
        ".webp";
      if (!(await read(thumb))) await write(thumb, small, "image/webp");
      const parent = s.photos.find(
        (x) => x.id === (job ? job.parent : b.parent),
      );
      const members = Array.isArray(b.members)
        ? [...new Set<string>(b.members)].filter((id) =>
            s.photos.some((x) => x.id === id),
          )
        : [];
      rows.unshift({
        inspiration: b.inspiration,
        creation: job?.id,
        collection: parent?.collection,
        id,
        path,
        thumb,
        hash,
        title: String(b.title || "未命名").slice(0, 120),
        original: path.includes("/originals/"),
        at: sync(r) && Date.parse(b.at) ? b.at : new Date().toISOString(),
        favorite: !!b.favorite,
        deleted: false,
        parent: parent?.id,
        series:
          parent?.series || String(job?.thread || b.series || id).slice(0, 64),
        members,
        width: meta.autoOrient.width,
        height: meta.autoOrient.height,
      });
    } else {
      if (b.revision !== s.revision)
        throw new Problem("图库已更新，请核对后重试", 409);
      if (change(s, b) === false) return json(s);
    }
    await save(doc);
    if (job) return json({ id: s.photos[0].id });
    if (b.op === "purge") {
      await clean();
      return json((await load()).state);
    }
    return json(s);
  } catch (e) {
    return error(e);
  }
}
