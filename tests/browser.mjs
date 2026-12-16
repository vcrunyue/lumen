import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const url = "http://127.0.0.1:18765";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  hasTouch: true,
});
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const $ = (selector) => page.locator(selector),
  btn = (name, root = page) =>
    root.getByRole("button", { name, exact: true }).first(),
  click = async (name, root) => btn(name, root).click();
const state = async () => {
  const r = await page.request.get(url + "/api");
  assert.equal(r.headers()["cache-control"], "private, no-store");
  return r.json();
};
const count = async (n) =>
  page.waitForFunction(
    (n) => document.querySelectorAll("article").length === n,
    n,
  );
const upload = async (files) =>
  $("input[type=file][multiple]").setInputFiles(files);
const snap = async (name) =>
  page.screenshot({ path: ".next/qa/" + name + ".png" });
const noOverflow = async () =>
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
const viewer = $(".viewer");
const waitSaved = () =>
  page.waitForFunction(
    () =>
      !document.querySelector(".queue progress") ||
      document.querySelector(".queue progress").value ===
        document.querySelector(".queue progress").max,
  );
async function drag(target, x, y, dx, dy) {
  const b = await target.boundingBox();
  assert.ok(b && b.width && b.height);
  await page.mouse.move(b.x + b.width * x, b.y + b.height * y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * (x + dx), b.y + b.height * (y + dy), {
    steps: 6,
  });
  await page.mouse.up();
}
try {
  mkdirSync(".next/qa", { recursive: true });
  assert.equal((await page.request.get(url + "/api")).status(), 401);
  await page.goto(url);
  await page.fill("[name=user]", "demo");
  await page.fill("[name=password]", "demo");
  await click("进入相册");
  await $(".hero").waitFor();
  const start = await state();
  assert(
    start.mock && start.photos.length === 0,
    "Use a fresh demo server only",
  );
  const pics = await Promise.all(
    Array.from({ length: 6 }, async (_, i) => ({
      name: "山影" + i + ".png",
      mimeType: "image/png",
      buffer: await sharp("public/hills.svg")
        .resize(600, 800 - i * 56)
        .tint(
          ["#839f95", "#978575", "#7390ae", "#63534e", "#d8c6a4", "#478779"][i],
        )
        .png()
        .toBuffer(),
    })),
  );
  await upload(pics.slice(0, 4));
  await count(4);
  const first = (await state()).photos[0];
  assert.match(
    (await page.request.get(url + "/api?id=" + first.id)).headers()[
      "cache-control"
    ],
    /private, max-age=31536000, immutable/,
  );
  const post = (data) =>
    page.request.post(url + "/api", {
      headers: { Origin: url, "X-Lumen": "1" },
      data,
    });
  assert.equal(
    (await post({ op: "trash", revision: 0, ids: [first.id] })).status(),
    409,
  );
  assert.equal(
    (
      await page.request.post(url + "/api", {
        headers: { "X-Lumen": "1" },
        data: { op: "favorite", ids: [first.id] },
      })
    ).status(),
    403,
  );
  await $(".heart").first().click();
  await $(".heart[aria-pressed=true]").waitFor();
  await click("我的收藏 1");
  await count(1);
  await $(".frame").first().click();
  await page.keyboard.press("f");
  await viewer.locator('[aria-label="收藏"][aria-pressed=false]').waitFor();
  await page.keyboard.press("ArrowRight");
  await viewer.getByText("1 / 1").waitFor();
  await page.keyboard.press("Escape");
  await click("作品集 4");
  await page.keyboard.press("/");
  assert(await $("#search").evaluate((e) => document.activeElement === e));
  await $("#search").fill("山影3");
  await count(1);
  await click("清空搜索");
  await count(4);
  await $(".frame").first().click();
  await $(".gesture img").evaluate((i) => i.decode());
  await $(".gesture").dblclick();
  await page.getByText("200%").waitFor();
  await drag($(".gesture"), 0.5, 0.5, 0.08, 0.1);
  await click("200%", viewer);
  await click("重命名", viewer);
  await viewer.locator("input").fill("山间");
  await page.keyboard.press("Enter");
  await viewer.getByText("山间", { exact: true }).waitFor();
  await click("信息", viewer);
  await page.getByLabel("标签", { exact: true }).fill("山景，海报，山景");
  await page.getByLabel("备注", { exact: true }).fill("雨后的光");
  await page.getByLabel("所属系列").fill("秋季");
  await click("保存信息");
  await page.getByText("信息已保存").waitFor();
  await click("关闭信息");
  await page.keyboard.press("e");
  await page.waitForFunction(
    () => document.querySelector(".art canvas")?.width === 600,
  );
  await drag($(".crop i"), 0.6, 0.6, -2, -2);
  await drag($(".crop"), 0.4, 0.4, 0.05, 0.05);
  await click("1:1");
  await click("水平翻转");
  await click("撤销");
  await click("重做");
  await click("滤镜预设");
  await click("清冷通透");
  await click("精细调色");
  await page.getByLabel("曝光", { exact: true }).fill("18");
  await snap("editor");
  const download = page.waitForEvent("download");
  await click("仅下载本地");
  assert.match((await download).suggestedFilename(), /精修.jpg$/);
  await click("另存为新版本");
  await $(".studio").waitFor({ state: "hidden" });
  await viewer.getByText("山间 · 精修").waitFor();
  const next = (await state()).photos[0];
  assert.equal(next.parent, first.id);
  assert.equal(next.series, "秋季");
  assert.equal(next.width, next.height);
  await click("上一版");
  await click("下一版");
  await page.keyboard.press("c");
  await $(".divider").waitFor();
  await drag($(".divider"), 0.5, 0.5, 3, 0);
  assert.notEqual(await $(".divider").getAttribute("aria-valuenow"), "50");
  await snap("compare");
  await click("关闭大图");
  await click("精修");
  await count(1);
  await click("全部");
  await count(5);
  for (const q of ["海报", "雨后的光", "秋季"]) {
    await $("#search").fill(q);
    await count(q === "秋季" ? 2 : 1);
  }
  await click("清空搜索");
  await click("按系列折叠");
  await count(4);
  await $(".stack .frame").click();
  await count(5);
  await click("按系列折叠");
  for (const n of [3, 4]) {
    await click("选择");
    const ids = (await state()).photos
      .slice(0, n)
      .map((p) => p.id)
      .reverse();
    for (let i = n - 1; i >= 0; i--) await $(".frame").nth(i).click();
    await click("拼图", $(".batch"));
    await $(".studio canvas").waitFor();
    await page.getByLabel("拼图标题").fill("合辑" + n);
    await click(n === 3 ? "左一右二" : "四宫格");
    await page.waitForFunction(
      () => document.querySelector(".studio canvas").width > 300,
    );
    if (n === 4) {
      await click("交换位置");
      await drag($(".studio canvas"), 0.2, 0.2, 0.5, 0);
      [ids[0], ids[1]] = [ids[1], ids[0]];
    }
    await snap("collage" + n);
    await click("保存到相册");
    await viewer.getByText("合辑" + n).waitFor();
    assert.deepEqual((await state()).photos[0].members, ids);
    await click("关闭大图");
  }
  await click("拼图", $(".segments"));
  await count(2);
  await click("全部");
  await click("管理形象");
  await upload([pics[4]]);
  await btn("删除原照").waitFor();
  await $(".looks button").nth(1).click();
  await page.getByLabel("审美风格").fill("光影");
  await click("保存资料");
  await click("管理形象");
  await click("取消定妆");
  await page.getByLabel("审美风格").fill("午后");
  await click("保存资料");
  await click("管理形象");
  await $("summary:visible").click();
  page.once("dialog", (d) => d.accept());
  await click("恢复此版本");
  assert.equal(await page.getByLabel("审美风格").inputValue(), "光影");
  assert.equal(
    await $(".looks button").nth(1).getAttribute("aria-pressed"),
    "true",
  );
  await click("保存资料");
  await click("管理形象");
  await $("summary:visible").click();
  const old = await state();
  await page.getByLabel("选择历史").first().check();
  page.once("dialog", (d) => d.accept());
  await click("删除所选历史 · 1");
  await page.waitForFunction(
    (n) => document.querySelectorAll('[aria-label="选择历史"]').length === n,
    old.history.length - 1,
  );
  assert.deepEqual((await state()).profile, old.profile);
  await click("删除原照");
  await click("确认删除");
  await btn("删除原照").waitFor({ state: "hidden" });
  await click("关闭形象");
  await click("回收站 1");
  await $(".badges").getByText("本人原照").waitFor();
  await $(".frame").first().click();
  await click("恢复", viewer);
  await page.getByText("已恢复至管理形象 · 本人原照").waitFor();
  await upload([pics[4], pics[5]]);
  await page.getByText(/该照片已在相册中/).waitFor();
  await count(8);
  await click("关闭队列");
  await $(".frame").first().click();
  await click("删除", viewer);
  await click("确认删除");
  await click("回收站 1");
  await $(".frame").click();
  await click("永久删除", viewer);
  await click("确认永久删除");
  await page.getByText("回收站是空的").waitFor();
  await upload([pics[5]]);
  await click("强制重新上传");
  await count(8);
  await waitSaved();
  assert.equal((await state()).deleted.length, 0);
  await page.locator("[role=status]").waitFor({ state: "hidden" });
  await page.locator(".queue").waitFor({ state: "hidden" });
  for (const [width, height] of [
    [1440, 960],
    [768, 1024],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() =>
      Promise.all(
        Array.from(document.querySelectorAll(".gallery img"), (i) =>
          i.decode(),
        ),
      ),
    );
    await noOverflow();
    await snap(String(width));
    const dark = await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    );
    await click("切换主题");
    await noOverflow();
    assert.notEqual(
      await page.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      ),
      dark,
    );
    await click("选择");
    await click("全选当前页");
    await noOverflow();
    assert.equal(await $(".batch").count(), 1);
    await click("取消选择");
  }
  await $(".frame").first().tap();
  await noOverflow();
  const touch = await page.context().newCDPSession(page);
  const dispatch = (type, coords) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: coords.map((x, id) => ({ x, y: 350, id })),
    });
  await dispatch("touchStart", [120, 235]);
  await dispatch("touchMove", [80, 275]);
  await dispatch("touchEnd", []);
  await page.waitForFunction(
    () => document.querySelector(".resetZoom").textContent !== "100%",
  );
  await $(".resetZoom").tap();
  await dispatch("touchStart", [280]);
  await dispatch("touchMove", [100]);
  await dispatch("touchEnd", []);
  await viewer.getByText("2 / 8").waitFor();
  await click("关闭大图");
  await click("新建作品集");
  await page.getByLabel("作品集名称").fill("夏季");
  await click("保存名称");
  await btn("夏季 · 0").waitFor();
  await click("作品菜单");
  await click("夏季");
  await click("夏季 · 1");
  await count(1);
  await click("管理作品集");
  page.once("dialog", (d) => d.accept());
  await click("删除作品集");
  await count(8);
  assert.equal(await $("header img,.hero .tag").count(), 0);
  await click("灵感库");
  await click("服饰");
  await upload([
    {
      ...pics[0],
      buffer: await sharp("public/hills.svg").resize(400, 600).png().toBuffer(),
    },
  ]);
  await count(1);
  await waitSaved();
  assert.equal((await state()).inspirations[0].inspiration, "服饰");
  await noOverflow();
  await click("作品菜单");
  await click("用于创作");
  await $(".levels summary").click();
  await $(".levels").getByText("90%").waitFor();
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 960],
  ]) {
    await page.setViewportSize({ width, height });
    await noOverflow();
    await snap("room" + width);
  }
  await page.getByLabel("创作描述").fill("测试写真");
  await click("生成写真");
  await $(".jobState").waitFor();
  await page.reload();
  await click("创作室");
  await click("取消", $(".jobState"));
  await $(".turn").getByText("已取消").waitFor();
  await $(".sessions summary").click();
  await page.getByLabel("选择对话").check();
  page.once("dialog", (d) => d.accept());
  await click("删除对话");
  await $(".sessions").waitFor({ state: "hidden" });
  assert.equal((await state()).photos.length, 9);
  await click("退出");
  await $("[name=user]").waitFor();
  assert.equal(
    (await page.request.get(url + "/api?id=" + first.id)).status(),
    401,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS gallery, editor, comparison, collages, profile, trash, reupload, layouts, gestures, auth",
  );
} catch (e) {
  await snap("error");
  throw e;
} finally {
  await browser.close();
}
