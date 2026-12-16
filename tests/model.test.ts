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
