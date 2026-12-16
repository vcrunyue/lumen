import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, change, type Photo } from "../lib/model";
function fixture() {
  const s = empty();
  s.photos = [
    { id: "1", hash: "hash1", path: "photo", thumb: "thumb", favorite: true },
    { id: "2", hash: "hash2", members: ["1"], parent: "1" },
  ] as Photo[];
  return s;
}
test("restore retains favorites", () => {
  const a = fixture();
  for (const op of ["trash", "restore"]) change(a, { op, ids: ["1"] });
  assert.equal(a.photos[0].favorite, true);
  assert.equal(a.photos[0].deleted, false);
});
test("protect look and reject active purge", () => {
  const s = fixture();
  change(s, { op: "profile", profile: { look: "1" }, ids: [] });
  for (const op of ["trash", "purge"])
    assert.throws(() => change(s, { op, ids: ["1"] }));
});
test("purge schedules both files and clears references", () => {
  const s = fixture();
  for (const op of ["trash", "purge"]) change(s, { op, ids: ["1"] });
  assert.deepEqual(s.deleted, ["hash1"]);
  assert.deepEqual(s.pending, ["photo", "thumb"]);
  assert.equal(s.photos.length, 1);
  assert.deepEqual(s.photos[0].members, []);
});
test("stale write cannot replace a newer revision", async () => {
  process.env.LUMEN_MOCK = "1";
  const { load, save } = await import("../lib/storage");
  const a = await load(),
    b = await load();
  await save(a);
  await assert.rejects(save(b));
  assert.equal((await load()).state.revision, 1);
});
test("meta trims, deduplicates and validates atomically", () => {
  const s = fixture(),
    edit = (meta: object, ids = ["1"]) => change(s, { op: "meta", ids, meta });
  edit({
    title: " 相片 ",
    note: "雨天",
    series: "街景",
    tags: [" A", "A", " B "],
  });
  const p = s.photos[0];
  assert.deepEqual(
    [p.title, p.note, p.series, p.tags],
    ["相片", "雨天", "街景", ["A", "B"]],
  );
  for (const meta of [
    { title: " " },
    { title: "a".repeat(121) },
    { note: "x".repeat(1001) },
    { series: "x".repeat(65) },
    { tags: [1] },
    { tags: ["x".repeat(25)] },
    { tags: Array.from({ length: 13 }, (_, i) => String(i)) },
    { title: "覆盖", tags: null },
  ])
    assert.throws(() => edit(meta));
  assert.equal(p.title, "相片");
  assert.throws(() => edit({ title: "x" }, ["1", "2"]));
  change(s, { op: "trash", ids: ["1"] });
  assert.throws(() => edit({ title: "x" }));
});
test("profile timestamps changes only, protects look, caps history", () => {
  const s = fixture(),
    save = (style: string) =>
      change(s, { op: "profile", ids: [], profile: { look: "1", style } });
  save("风格");
  save("风格");
  assert.equal(s.history.length, 1);
  assert.ok(Date.parse(s.history[0].savedAt!));
  assert.throws(() => change(s, { op: "trash", ids: ["1"] }));
  for (let i = 0; i < 35; i++) save(String(i));
  assert.equal(s.history.length, 30);
  assert.equal(s.history[0].style, "33");
});
test("templates fit every canvas and keep all slots", async () => {
  const { templates, geometry } = await import("../lib/collage");
  for (let n = 2; n <= 9; n++)
    for (const template of templates(n))
      for (const ratio of ["4:5", "3:4", "1:1", "16:9", "2:1"]) {
        const { width, height, cells } = geometry(n, {
          template,
          ratio,
          gap: 48,
          radius: 32,
          color: "#fff",
        });
        assert.equal(cells.length, n);
        for (const c of cells)
          assert(
            c.w > 0 &&
              c.h > 0 &&
              c.x >= 0 &&
              c.y >= 0 &&
              c.x + c.w <= width &&
              c.y + c.h <= height,
          );
      }
});
import { submit, command, type Queue } from "../lib/creation";
test("collections and hidden history preserve photos, versions and stable series", () => {
  const a = fixture();
  a.photos[1].series = "group";
  change(a, { op: "newCollection", ids: [], name: "冬" });
  const collection = a.collections![0].id;
  change(a, { op: "renameCollection", ids: [], collection, name: "秋" });
  assert.equal(a.collections![0].name, "秋");
  change(a, { op: "move", ids: ["1", "2"], collection });
  change(a, { op: "cover", ids: ["2"], collection });
  assert.equal(a.collections![0].cover, "2");
  change(a, { op: "seriesName", ids: ["2"], name: "街景" });
  change(a, { op: "dropCollection", ids: [], collection });
  change(a, { op: "forgetVersions", ids: ["1", "2"] });
  assert.equal(a.photos.length, 2);
  assert.ok(a.photos.every((p) => p.hiddenHistory && !p.collection));
  assert.equal(a.photos[1].parent, "1");
  assert.equal(a.seriesNames?.group, "街景");
  change(a, { op: "profile", profile: { look: "1" }, ids: [] });
  change(a, { op: "forgetProfile", ids: ["0"] });
  assert.equal(a.profile.look, "1");
  assert.throws(() => change(a, { op: "trash", ids: ["1"] }));
});
test("references and jobs stay independent from the gallery", () => {
  const a = fixture(),
    q: Queue = { jobs: [], paused: false, seen: 0 };
  a.photos[0].original = true;
  a.inspirations = [{ ...a.photos[1], id: "r", inspiration: "服饰" }];
  const request = {
    prompt: "",
    refs: ["", "r", ""],
    strength: [45, 75, 90, 70],
    total: 3,
  };
  assert.throws(() => change(a, { op: "move", ids: ["r"] }));
  assert.throws(() => submit(q, a, { ...request, total: 5 }));
  assert.throws(() =>
    submit(q, a, { ...request, strength: [45, 75, 101, 70] }),
  );
  const thread = submit(q, a, request);
  assert.equal(q.jobs.length, 3);
  assert.throws(() => command(q, "forget", [thread]));
  for (const j of q.jobs) command(q, "cancel", [j.id]);
  command(q, "forget", [thread]);
  assert.equal(q.jobs.length, 0);
  change(a, { op: "trash", ids: ["r"] });
  assert.throws(() => submit(q, a, request));
  assert.equal(a.photos.length, 2);
});
