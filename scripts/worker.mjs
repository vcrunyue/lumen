import { put } from "@vercel/blob/client";
import { generate, failureMessages } from "./generate.mjs";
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
// Retry input transfer only, before starting the CLI. Secondary angles are
// placed into 600px cells, so the existing 860px previews retain the detail needed.
async function input(token, id, preview) {
  const query = "?id=" + encodeURIComponent(id);
  for (let attempt = 0; ; attempt++) {
    try {
      return await api(null, token, query + (preview ? "&thumb=1" : ""));
    } catch (e) {
      if (attempt >= 2 || [401, 403, 404].includes(e.status)) throw e;
      await sleep(1200 * (attempt + 1));
    }
  }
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
  const audit = (event) =>
    writeFileSync(
      file(test ? "probe-event.json" : "worker-event.json"),
      JSON.stringify({ id, at: Date.now(), ...event }),
    );
  audit({ stage: "input" });
  try {
    b = await generate(
      data,
      (x) =>
        input(
          token,
          x,
          data.job.inputs.length > 7 &&
            data.job.inputs.slice(1, -5).includes(x),
        ),
      () => progress(token, "generating"),
      audit,
    );
  } catch (e) {
    const reason = Object.hasOwn(failureMessages, e.message)
      ? e.message
      : "output";
    if (test) console.log(reason);
    await progress(token, "failed", failureMessages[reason]);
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
