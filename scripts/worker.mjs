import { put } from "@vercel/blob/client";
import { generate } from "./generate.mjs";
import { fileURLToPath } from "node:url";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  unlinkSync,
} from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
const file = (name) =>
  fileURLToPath(new URL("../.private/" + name, import.meta.url));
const test = process.argv.includes("--demo");
const config = test
  ? { origin: "http://127.0.0.1:18765", key: process.env.LUMEN_WORKER }
  : JSON.parse(readFileSync(file("worker.json")));
if (!config.key || (!test && config.origin !== "https://lumen.vcrunyue.top"))
  throw Error("Invalid worker configuration");
if (config.codex && !process.env.LUMEN_CODEX)
  process.env.LUMEN_CODEX = config.codex;
const receipt = file(test ? "qa-receipt.json" : "pending-result.json");
function record(r) {
  writeFileSync(receipt + ".tmp", JSON.stringify(r));
  renameSync(receipt + ".tmp", receipt);
}
async function api(body, token = "", query = "", raw) {
  const r = await fetch(config.origin + "/api" + query, {
    method: body || raw ? "POST" : "GET",
    headers: {
      "X-Lumen": "1",
      "X-Job": token,
      Authorization: "Bearer " + config.key,
    },
    redirect: "error",
    body: raw || (body ? JSON.stringify(body) : undefined),
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok)
    throw Object.assign(Error("http " + r.status), { status: r.status });
  return !body && !raw ? Buffer.from(await r.arrayBuffer()) : r.json();
}
async function progress(token, status, error) {
  return api({ op: "studio", action: "progress", status, error }, token);
}
async function deliver() {
  const recordData = JSON.parse(readFileSync(receipt)),
    { token, id, title } = recordData;
  await progress(token, "upload");
  if (!recordData.path) {
    const b = readFileSync(file(id + ".png"));
    const t = await api({ op: "ticket", type: "image/png" }, token);
    if (t.mock !== test) throw Error("environment");
    if (test) await api(null, token, "?stage=" + encodeURIComponent(t.path), b);
    else
      await put(t.path, b, {
        token: t.token,
        access: "private",
        contentType: "image/png",
      });
    recordData.path = t.path;
    record(recordData);
  }
  await api({ op: "add", title, path: recordData.path }, token);
  await progress(token, "done");
  unlinkSync(receipt);
  unlinkSync(file(id + ".png"));
}
async function tick(paused) {
  if (existsSync(receipt)) {
    try {
      await deliver();
    } catch (e) {
      if ([403, 422].includes(e.status)) {
        const r = JSON.parse(readFileSync(receipt));
        if (e.status === 422)
          await progress(
            r.token,
            "failed",
            "图片已在相册中或已删除，请检查作品。",
          );
        renameSync(receipt, file(r.id + ".unconfirmed.json"));
      }
      throw e;
    }
    return true;
  }
  const data = await api({ op: "studio", action: "claim", paused });
  if (!data.job) return false;
  const { id, token } = data.job;
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("job");
  let b;
  try {
    b = await generate(
      data,
      (x) => api(null, token, "?id=" + encodeURIComponent(x)),
      () => progress(token, "generating"),
    );
  } catch (e) {
    if (test) console.log(e.message);
    await progress(
      token,
      "failed",
      "未能确认唯一成片。请检查 Codex 登录、额度和输出后再重试。",
    );
    return true;
  }
  writeFileSync(file(id + ".png"), b);
  record({
    id,
    token,
    title:
      "写真 · " +
      new Date().toLocaleDateString("sv-SE") +
      " · " +
      data.job.position,
  });
  await deliver();
  return true;
}
let delay = 0,
  last = "";
for (;;) {
  const mode =
    !test && existsSync(file("mode"))
      ? readFileSync(file("mode"), "utf8").trim()
      : "run";
  if (mode === "stop") {
    await tick(true).catch(() => {});
    break;
  }
  if (Date.now() >= delay || mode !== last) {
    last = mode;
    try {
      const worked = await tick(mode === "pause");
      delay = Date.now() + (worked ? 1500 : 45000);
      if (!test)
        writeFileSync(
          file("worker-status"),
          new Date().toISOString() + " " + (worked ? "processed" : mode),
        );
      if (test) {
        console.log(worked ? "saved" : "idle");
        break;
      }
    } catch (e) {
      if (test) throw e;
      writeFileSync(
        file("worker-status"),
        new Date().toISOString() +
          " retry " +
          (e.status || e.name || "network"),
      );
      delay = Date.now() + 60000;
    }
  }
  await sleep(1500);
}
