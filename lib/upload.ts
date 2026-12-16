import { put } from "@vercel/blob/client";
import type { Album } from "./model";
export async function api(body?: object) {
  const r = await fetch("/api", {
    method: body ? "POST" : "GET",
    headers: { "X-Lumen": "1" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(Error(data.error), {
      status: r.status,
      code: data.code,
    });
  return data;
}
export type Options = {
  inspiration?: import("./model").Kind;
  original?: boolean;
  members?: string[];
  parent?: string;
  series?: string;
  title?: string;
  force?: boolean;
};
export async function send(
  file: File,
  options: Options | boolean = {},
  legacyMembers: string[] = [],
): Promise<Album> {
  const opts =
    typeof options === "boolean"
      ? { original: options, members: legacyMembers }
      : options;
  const {
    original,
    members = legacyMembers,
    parent,
    series,
    title,
    force,
  } = opts;
  if (file.size > 33554432) throw Error("每张照片最多 32 MB");
  const { path, mock, token } = await api({
    op: "ticket",
    type: file.type,
    inspiration: opts.inspiration,
    original,
  });
  if (mock) {
    const r = await fetch("/api?stage=" + encodeURIComponent(path), {
      method: "POST",
      body: file,
      headers: { "X-Lumen": "1" },
    });
    if (!r.ok) throw Error("上传失败");
  } else
    await put(path, file, { access: "private", token, contentType: file.type });
  for (let i = 0; ; i++) {
    try {
      return await api({
        op: "add",
        path,
        inspiration: opts.inspiration,
        parent,
        series,
        force,
        title: title || file.name.replace(/\.[^.]+$/, ""),
        members,
      });
    } catch (e) {
      if (
        i === 2 ||
        !(
          e instanceof Error &&
          "status" in e &&
          [409, 503].includes(Number(e.status))
        )
      )
        throw e;
      await new Promise((resolve) => setTimeout(resolve, 500 * (i + 1)));
    }
  }
}
