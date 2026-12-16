import sharp from "sharp";
import { mkdirSync } from "node:fs";
mkdirSync(".private", { recursive: true });
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:18765";
let cookie = "";
async function api(body, query = "", raw) {
  const r = await fetch(origin + "/api" + query, {
    method: body || raw ? "POST" : "GET",
    headers: { origin, cookie, "X-Lumen": "1" },
    body: raw || JSON.stringify(body),
  });
  if (body?.op === "login") cookie = r.headers.get("set-cookie").split(";")[0];
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
await api({ op: "login", user: "demo", password: "demo" });
const s = await api();
assert(s.mock && s.photos.length === 0);
let refs = ["", "", ""];
for (let i = 0; i < 3; i++) {
  const original = i === 0,
    inspiration = ["", "场景", "服饰"][i];
  const { path } = await api({
    op: "ticket",
    type: "image/png",
    original,
    inspiration,
  });
  await api(
    null,
    "?stage=" + encodeURIComponent(path),
    await sharp("public/hills.svg")
      .resize(560, 640)
      .tint(["#ae8974", "#729478", "#774a45"][i])
      .png()
      .toBuffer(),
  );
  const result = await api({ op: "add", path, original, inspiration });
  if (!original) refs[i - 1] = result.inspirations[0].id;
}
let thread, parent;
for (const prompt of [
  "生成一个山丘上的棕色陶土人偶，以三个色板分别为人偶、山丘和外套参考。",
  "保留上张作品，增加一顶浅蓝帽子",
]) {
  const q = await api({
    op: "studio",
    action: "submit",
    request: {
      prompt,
      refs,
      parent,
      thread,
      strength: [45, 75, 90, 70],
      total: 1,
    },
  });
  thread = q.thread;
  const child = spawn(
    process.execPath,
    ["--use-env-proxy", "scripts/worker.mjs", "--demo"],
    { stdio: "inherit", windowsHide: true },
  );
  await new Promise((resolve) => child.on("exit", resolve));
  const j = (await api({ op: "studio", action: "list" })).jobs.at(-1);
  console.log(j.status);
  assert.equal(j.status, "done");
  const item = (await api()).photos.find((x) => x.id === j.result);
  assert.equal(item.parent, parent);
  parent = item.id;
}
console.log("Two rounds passed");
