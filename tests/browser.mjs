import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
page.setDefaultTimeout(5000);
page.on("response", async (r) => {
  if (r.url().includes("/api") && r.status() >= 400)
    console.log(r.status(), (await r.text()).slice(0, 150));
});
page.on("pageerror", (e) => console.log(e.message));
const click = (name) => page.getByRole("button", { name }).first().click();
const url = "http://127.0.0.1:18765";
try {
  await page.goto(url);
  await page.fill("[name=user]", "demo");
  await page.fill("[name=password]", "demo");
  await page.screenshot({ path: ".private/login.jpg" });
  await click("进入相册");
  const pics = await Promise.all(
    [0, 1, 2, 3].map(async (i) => ({
      name: "静物 " + i + ".png",
      mimeType: "image/png",
      buffer: await sharp("public/hills.svg")
        .resize(360, 460 - i * 25)
        .png()
        .toBuffer(),
    })),
  );
  if (!(await page.locator("article").count()))
    await page.locator("input[type=file]").setInputFiles(pics);
  await page.locator("article").nth(3).waitFor();
  await page.locator(".heart").first().click();
  await click("我的收藏");
  assert.equal(await page.locator("article").count(), 1);
  await click("作品集");
  for (const [width, height] of [
    [1440, 960],
    [768, 1024],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: ".private/" + width + ".jpg" });
    await click("切换主题");
  }
  await click("选择");
  for (let i = 0; i < 4; i++) await page.locator(".frame").nth(i).click();
  await click("拼图");
  await page.locator("article").nth(4).waitFor();
  await page.locator(".frame").first().click();
  await click("删除");
  await click("确认删除");
  await click("回收站");
  await page.locator(".frame").first().click();
  await click("恢复");
  await click("作品集");
  await page.locator(".frame").first().click();
  await click("删除");
  await click("确认删除");
  await click("回收站");
  await page.locator(".frame").first().click();
  await click("永久删除");
  await click("确认永久删除");
  await page.getByText("回收站是空的").waitFor();
  await click("作品集");
  await click("选择");
  for (let i = 0; i < 3; i++) await page.locator(".frame").nth(i).click();
  await click("拼图");
  await page.getByText("3 宫格", { exact: true }).waitFor();
  await click("退出");
  await page.locator("[name=user]").waitFor();
  console.log("PASS");
} finally {
  await browser.close();
}
