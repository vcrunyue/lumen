import {
  createHmac,
  scryptSync,
  timingSafeEqual,
  randomBytes,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mock } from "./storage";
import { Problem } from "./model";
const env = process.env;
const secret = mock
  ? randomBytes(32).toString("hex")
  : env.LUMEN_SESSION?.trim();
const equal = (a: string, b: string) =>
  !!b &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
const mac = (s: string) => {
  if (!secret) throw new Problem("尚未配置登录", 503);
  return createHmac("sha256", secret).update(s).digest("hex");
};
export const sync = (r: NextRequest) =>
  !mock &&
  !!env.LUMEN_SYNC &&
  equal(
    r.headers.get("authorization") || "",
    "Bearer " + env.LUMEN_SYNC.trim(),
  );
export function authorize(r: NextRequest) {
  if (sync(r)) return;
  if (
    r.method === "POST" &&
    r.headers.get("origin") !==
      (process.env.VERCEL ? "https://" : "http://") + r.headers.get("host")
  )
    throw new Problem("请求来源无效", 403);
  const [expires, sig] = (r.cookies.get("lumen")?.value || "").split(".");
  if (!(Number(expires) > Date.now()) || !equal(sig || "", mac(expires)))
    throw new Problem("请登录", 401);
}
const attempts = new Map<string, number[]>();
export function login(
  r: NextRequest,
  user: string,
  password: string,
  remember: boolean,
) {
  const ip = r.headers.get("x-vercel-forwarded-for") || "local";
  const now = Date.now(),
    recent = (attempts.get(ip) || []).filter((t) => now - t < 600000);
  if (recent.length >= 6) throw new Problem("尝试次数过多，请稍后再试", 429);
  attempts.set(ip, [...recent, now]);
  const [salt, hash] = (env.LUMEN_HASH?.trim() || "").split(":");
  if (
    !(mock
      ? user === "demo" && password === "demo"
      : hash &&
        typeof password === "string" &&
        password.length <= 256 &&
        equal(scryptSync(password, salt, 64).toString("hex"), hash) &&
        user === env.LUMEN_USER?.trim())
  )
    throw new Problem("账号或密码错误", 401);
  attempts.delete(ip);
  const seconds = remember ? 2592000 : 43200,
    exp = String(now + seconds * 1000);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("lumen", exp + "." + mac(exp), {
    httpOnly: true,
    secure: !!env.VERCEL,
    sameSite: "strict",
    path: "/",
    maxAge: remember ? seconds : undefined,
  });
  return res;
}
export const worker = (r: NextRequest) =>
  !!env.LUMEN_WORKER?.trim() &&
  equal(
    r.headers.get("authorization") || "",
    "Bearer " + env.LUMEN_WORKER.trim(),
  );
