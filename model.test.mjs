import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, mission, reward, status, stats, roll, fresh } from "./model.ts";
import { assign, claim, linked, copy } from "./model.ts";
test("Independent rewards, undo and single use", () => {
  const p = plan(),
    a = mission(),
    b = mission();
  a.xp = 50;
  b.xp = 10;
  p.tasks.push(a, b);
  for (const t of p.tasks) assign(p, t.id, { ...reward(), name: "Same name" });
  const [r, z] = p.perks;
  assert.equal(claim(p, r.id), false);
  b.done = true;
  assert.equal(status(p, r).open, false);
  assert.equal(status(p, z).open, true);
  b.done = false;
  assert.equal(stats(p).earned, 0);
  b.done = true;
  assert.equal(stats(p).xp, 10);
  assert.equal(claim(p, z.id), true);
  b.done = false;
  b.done = true;
  assert.equal(claim(p, z.id), false);
  assert.equal(stats(copy(p)).earned, 0);
});
test("Recurring reward resets across closed days", () => {
  const s = fresh(),
    p = plan(),
    t = { ...mission(), daily: true, done: true };
  s.days["2026-03-07"] = p;
  p.tasks.push(t);
  assign(p, t.id, { ...reward(), name: "Gaming", minutes: "60", used: true });
  roll(s, "2026-03-10");
  roll(s, "2026-03-10");
  const d = s.days["2026-03-10"];
  assert.equal(d.perks.length, 1);
  assert.equal(linked(d, t.id).minutes, "60");
  assert.equal(stats(d).earned, 0);
});
test("Prior shared rewards cannot unlock automatically", () => {
  const s = fresh(),
    p = plan();
  s.days[s.start] = p;
  p.tasks.push({ ...mission(), done: true });
  p.perks.push({ ...reward(), rule: "All missions" });
  roll(s);
  assert.equal(stats(p).earned, 0);
  assert.equal(p.perks.length, 1);
});
test("Skipped days only repeat daily missions", () => {
  const s = fresh(),
    p = plan();
  s.days["2026-03-07"] = p;
  p.tasks.push(mission(), { ...mission(), daily: true, done: true });
  p.perks.push(reward());
  roll(s, "2026-03-10");
  roll(s, "2026-03-10");
  const day = s.days["2026-03-10"];
  assert.equal(day.tasks.length, 1);
  assert.equal(stats(day).xp, 0);
  assert.equal(day.perks.length, 0);
});
