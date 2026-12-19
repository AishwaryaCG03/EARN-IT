import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcile, same, EditConflict } from "./reconcile.ts";
import {
  date,
  roll,
  fresh,
  mission,
  reward,
  assign,
  stats,
  plan,
  syncDaily,
} from "./model.ts";
const day = date();
function devices() {
  const base = roll(fresh());
  const t = { ...mission(), name: "Study", xp: 50 };
  base.days[day].tasks.push(t);
  assign(base.days[day], t.id, { ...reward(), name: "Game" });
  return [base, structuredClone(base), structuredClone(base)];
}
test("Changes to distinct mission fields and new items on two devices all survive", () => {
  const [base, a, b] = devices();
  a.days[day].tasks[0].done = true;
  b.days[day].tasks[0].name = "Learn music";
  b.days[day].tasks.push(mission());
  a.days[day].tasks.push(mission());
  const result = reconcile(base, a, b).days[day];
  assert.equal(result.tasks.length, 3);
  assert.equal(result.tasks[0].name, "Learn music");
  assert.deepEqual(stats(result), { xp: 50, n: 1, earned: 1, score: 33 });
});
test("Identical toggles, imported snapshots and a previously used reward are not duplicated", () => {
  const [base, a, b] = devices();
  a.days[day].tasks[0].done = true;
  b.days[day].tasks[0].done = true;
  a.days[day].perks[0].used = true;
  a.guestImports = ["desktop"];
  b.guestImports = ["phone", "desktop"];
  const result = reconcile(base, a, b);
  assert.equal(result.days[day].perks[0].used, true);
  assert.equal(stats(result.days[day]).xp, 50);
  assert.deepEqual(result.guestImports, ["phone", "desktop"]);
});
test("Conflicting fields, deletion against edits, and changed commitments require review", () => {
  const [base, a, b] = devices();
  a.days[day].tasks[0].name = "A";
  b.days[day].tasks[0].name = "B";
  assert.throws(() => reconcile(base, a, b), EditConflict);
  b.days[day].tasks = [];
  assert.throws(() => reconcile(base, a, b), EditConflict);
  b.days[day] = { ...base.days[day], strict: true };
  assert.throws(() => reconcile(base, a, b), EditConflict);
});
test("Separate mission deletions never resurrect deleted items", () => {
  const [base, a, b] = devices();
  a.days[day].tasks = [];
  a.days[day].perks = [];
  b.days[day].tasks.push({ ...mission(), name: "New" });
  assert.deepEqual(
    reconcile(base, a, b).days[day].tasks.map((t) => t.name),
    ["New"],
  );
});
test("Reordered database fields do not cause another save", () => {
  assert.ok(
    same(
      { data: [{ done: true, xp: 30 }] },
      { data: [{ xp: 30, done: true }] },
    ),
  );
});
test("A device behind midnight does not reset another device’s completed recurrence", () => {
  const source = plan(),
    target = plan();
  source.tasks.push({ ...mission(), daily: true });
  syncDaily(source, target);
  target.tasks[0].done = true;
  syncDaily(source, target);
  assert.equal(target.tasks[0].done, true);
});
