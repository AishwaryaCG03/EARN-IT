import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  date,
  guest,
  roll,
  mission,
  reward,
  plan,
  assign,
  stats,
  linked,
} from "./model.ts";
import { previewGuest } from "./guestMerge.ts";

function add(p, name, done = true) {
  const t = { ...mission(), name, done };
  p.tasks.push(t);
  assign(p, t.id, {
    ...reward(),
    name: "Reward " + name,
    minutes: "45",
    used: done,
  });
  return t;
}
test("Guest preview leaves the account untouched and copies earned privileges, history, daily links and templates", async () => {
  const account = roll({ ...fresh(), name: "Account" });
  const local = fresh(),
    yesterday = date(-1),
    today = date();
  local.days[yesterday] = plan();
  local.days[yesterday].log.push("Missed due to travel");
  const task = add(local.days[yesterday], "Sleep early");
  task.daily = true;
  local.templates.push({ name: "Monday", p: plan() });
  const backup = structuredClone(account),
    raw = JSON.stringify(local);
  const { merged, templates } = await previewGuest(account, raw);
  assert.deepEqual(account, backup);
  assert.equal(templates, 1);
  assert.equal(merged.name, "Account");
  assert.equal(merged.start, yesterday);
  assert.equal(stats(merged.days[yesterday]).xp, 30);
  assert.equal(stats(merged.days[today]).xp, 0);
  assert.equal(linked(merged.days[yesterday], task.id).used, true);
  assert.equal(linked(merged.days[today], task.id).used, false);
  assert.deepEqual(merged.days[yesterday].log, local.days[yesterday].log);
  merged.days[yesterday].tasks[0].name = "Revised";
  merged.days[today].tasks = [];
  merged.templates = [];
  assert.equal(await previewGuest(merged, raw), null);
});
test("Second device import skips duplicate names, account edits, explicit deletions and their linked rewards", async () => {
  const account = roll(fresh()),
    local = roll(fresh()),
    today = date();
  const cloud = account.days[today],
    fromGuest = local.days[today];
  add(cloud, "Morning run", false);
  add(fromGuest, "morning   RUN");
  const old = add(fromGuest, "Deleted");
  cloud.skip.push(old.id);
  const renamed = add(fromGuest, "Old name");
  cloud.tasks.push({ ...renamed, name: "New name", done: false });
  add(fromGuest, "New mission");
  account.templates.push({ name: "Morning", p: plan() });
  local.templates.push({ name: " morning", p: plan() });
  const result = await previewGuest(account, JSON.stringify(local));
  assert.equal(result.tasks, 1);
  assert.equal(result.perks, 1);
  assert.equal(result.templates, 0);
  assert.equal(result.skipped, 7);
  assert.deepEqual(
    result.merged.days[today].tasks.map((t) => t.name),
    ["Morning run", "New name", "New mission"],
  );
  assert.equal(stats(result.merged.days[today]).xp, 30);
});
test("Strict and historical shared plans remain unchanged. An empty account can import a complete commitment", async () => {
  const account = roll(fresh()),
    local = roll(fresh());
  const today = date(),
    past = date(-1),
    tomorrow = date(1);
  account.days[today].strict = true;
  add(account.days[today], "Strict", false);
  add(local.days[today], "Guest");
  local.days[tomorrow].strict = true;
  local.days[tomorrow].committed = true;
  add(local.days[tomorrow], "Commit", false);
  account.days[past] = plan();
  local.days[past] = plan();
  account.days[past].perks.push({ ...reward(), rule: "All missions" });
  add(local.days[past], "Missed", false);
  const { merged, protectedDays } = await previewGuest(
    account,
    JSON.stringify(local),
  );
  assert.deepEqual(merged.days[today], account.days[today]);
  assert.deepEqual(merged.days[past], account.days[past]);
  assert.deepEqual(merged.days[tomorrow], local.days[tomorrow]);
  assert.equal(protectedDays, 2);
});
test("Fresh guest examples add no XP or history. Edited examples survive", async () => {
  const account = roll(fresh()),
    demo = guest();
  const first = await previewGuest(account, JSON.stringify(demo));
  assert.equal(first.examples, 6);
  assert.deepEqual(first.merged, account);
  demo.days[demo.start].tasks[0].done = true;
  const second = await previewGuest(account, JSON.stringify(demo));
  assert.equal(second.examples, 5);
  assert.equal(second.tasks, 1);
  assert.equal(stats(second.merged.days[demo.start]).xp, 50);
});
test("Corrupt guest data is rejected before any account mutation", async () => {
  const account = roll(fresh()),
    backup = structuredClone(account);
  await assert.rejects(previewGuest(account, "{}"));
  await assert.rejects(
    previewGuest(
      account,
      '{"name":"User","days":{"__proto__":{}},"templates":[]}',
    ),
  );
  assert.deepEqual(account, backup);
});
