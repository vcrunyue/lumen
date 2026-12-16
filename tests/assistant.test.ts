import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { prepare, instruction } from "../scripts/generate.mjs";
test("six angles become two identity inputs without shifting clothing, pose or parent", async () => {
  const inputs = [
    "main",
    "b",
    "c",
    "d",
    "e",
    "f",
    "look",
    "scene",
    "shirt",
    "pose",
    "last",
  ];
  const received: string[] = [],
    saved: Buffer[] = [];
  const source = await sharp("public/hills.svg")
    .resize(360, 420)
    .png()
    .toBuffer();
  const job = await prepare(
    { inputs, strength: [45, 75, 90, 70], total: 1 },
    async (id: string) => {
      received.push(id);
      return source;
    },
    async (bytes: Buffer) => {
      saved.push(bytes);
    },
  );
  assert.deepEqual(received, inputs);
  assert.equal(saved.length, 7);
  assert.equal((await sharp(saved[0]).metadata()).width, 360);
  assert.equal((await sharp(saved[1]).metadata()).height, 2160);
  const prompt = instruction({ job, profile: {}, context: [] });
  assert.match(
    prompt,
    /本人身份原照、同一人多角度原照.*已确认定妆、环境与摄影、独立服装、独立动作、待修改上一版/,
  );
  assert.match(prompt, /45\/75\/90\/70/);
});
test("empty optional slots do not add files or move the lone clothing reference", async () => {
  const source = await sharp("public/hills.svg")
    .resize(150, 200)
    .png()
    .toBuffer();
  const received: string[] = [];
  const job = await prepare(
    { inputs: ["main", "", "", "shirt", "", ""], strength: [45, 75, 90, 70] },
    async (id: string) => {
      received.push(id);
      return source;
    },
    async () => {},
  );
  assert.deepEqual(received, ["main", "shirt"]);
  assert.match(
    instruction({ job, profile: {}, context: [] }),
    /依次为 本人身份原照、独立服装。/,
  );
});
