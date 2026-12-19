export const id = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
export function date(offset = 0, base = new Date()) {
  let d = new Date(base);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const next = (s: string, n = 1) => date(n, new Date(s + "T12:00"));
export const mission = () => ({
  id: id() as string,
  name: "",
  xp: 30,
  desc: "",
  time: "",
  daily: false,
  done: false,
  inherited: false,
});
export const reward = () => ({
  id: id() as string,
  name: "",
  icon: 9,
  minutes: "",
  rule: "Manual",
  links: [] as string[],
  percent: 75,
  used: false,
});
export const plan = () => ({
  skip: [] as string[],
  tasks: [] as ReturnType<typeof mission>[],
  perks: [] as ReturnType<typeof reward>[],
  strict: false,
  committed: false,
  log: [] as string[],
});
export type Plan = ReturnType<typeof plan>;
export const fresh = () => ({
  name: "Alex",
  start: date(),
  days: {} as Record<string, Plan>,
  templates: [] as { name: string; p: Plan }[],
  sample: false,
});
export type State = ReturnType<typeof fresh> & { guestImports?: string[] };
export function guest() {
  const s = fresh(),
    p = plan();
  s.sample = true;
  s.days[s.start] = p;
  p.tasks = [
    "Finish project proposal",
    "Morning workout",
    "Study Spanish",
    "Read 20 pages",
    "Meditate for 10 minutes",
    "Plan tomorrow",
  ].map((name, i) => ({
    ...mission(),
    name,
    xp: [50, 50, 30, 30, 10, 10][i],
    time: ["17:00", "08:00", "19:00", "", "", "21:30"][i],
    done: [1, 3, 4].includes(i),
  }));
  return s;
}
type Perk = ReturnType<typeof reward>;
export function linked(p: Plan, taskId: string) {
  return p.perks.find(
    (r) => r.rule === "Manual" && r.links.length === 1 && r.links[0] === taskId,
  );
}
function migrate(p: Plan) {
  const original = structuredClone(p.perks);
  for (const r of p.perks) {
    if (r.rule === "Manual") continue;
    const [taskId] = r.links;
    const exact =
      r.rule === "Linked missions" &&
      r.links.length === 1 &&
      p.tasks.some((t) => t.id === taskId) &&
      !original.some(
        (other) =>
          other.id !== r.id &&
          other.links.length === 1 &&
          other.links[0] === taskId &&
          ["Manual", "Linked missions"].includes(other.rule),
      );
    Object.assign(r, {
      previousRule: r.rule,
      previousLinks: r.links,
      rule: "Manual",
      links: exact ? [taskId] : [],
    });
  }
}
export function claim(p: Plan, rewardId: string) {
  const r = p.perks.find((item) => item.id === rewardId);
  if (!r || r.used || !status(p, r).open) return false;
  r.used = true;
  return true;
}
export function assign(p: Plan, taskId: string, r: Perk) {
  const prior = linked(p, taskId);
  if (prior?.used) return;
  p.perks = p.perks.filter((item) => item !== prior && item.id !== r.id);
  if (r.name.trim())
    p.perks.push({
      ...r,
      name: r.name.trim(),
      rule: "Manual",
      links: [taskId],
    });
}
export function status(p: Plan, r: Perk) {
  const task = p.tasks.find((t) => t.id === r.links[0]);
  return {
    open:
      r.used ||
      Boolean(
        r.rule === "Manual" &&
        r.links.length === 1 &&
        task?.done &&
        linked(p, task.id) === r,
      ),
  };
}
// Preserve prior scores from plans predating manual linking.
export function historical(p: Plan, r: Perk) {
  if (r.rule === "Manual") return status(p, r).open;
  const t = p.tasks.filter((m) =>
    r.rule === "Linked missions"
      ? r.links.includes(m.id)
      : r.rule === "High priority"
        ? m.xp === 50
        : true,
  );
  const count = t.filter((m) => m.done).length,
    total =
      r.rule === "Linked missions"
        ? r.links.length
        : r.rule === "Percentage"
          ? Math.ceil((t.length * r.percent) / 100)
          : t.length;
  return r.used || (total > 0 && count >= total);
}
export function stats(p: Plan) {
  const done = p.tasks.filter((m) => m.done),
    n = done.length;
  return {
    n,
    score: p.tasks.length ? Math.floor((n * 100) / p.tasks.length) : 0,
    xp: done.reduce((a, m) => a + m.xp, 0),
    earned: p.perks.filter((r) => historical(p, r)).length,
  };
}
export function copy(p: Plan): Plan {
  return {
    ...plan(),
    tasks: p.tasks.map((t) => ({ ...t, done: false, inherited: false })),
    perks: p.perks.map((r) => ({ ...r, used: false })),
  };
}
export function syncDaily(source: Plan, target: Plan) {
  // A device farther east may already have started this date.
  if (target.tasks.some((t) => t.done) || target.perks.some((r) => r.used))
    return;
  if (!target.strict) {
    for (const t of [...target.tasks]) {
      if (!t.inherited) continue;
      target.tasks = target.tasks.filter((x) => x !== t);
      target.perks = target.perks.filter((r) => r.links[0] !== t.id);
    }
  }
  for (const t of source.tasks) {
    if (
      !t.daily ||
      target.skip.includes(t.id) ||
      target.tasks.some((x) => x.id === t.id)
    )
      continue;
    target.tasks.push({ ...t, done: false, inherited: true });
    const r = linked(source, t.id);
    if (r) target.perks.push({ ...r, links: [t.id], used: false });
  }
}
export function roll(s: State, today = date()) {
  for (const [k, p] of Object.entries(s.days)) if (k >= today) migrate(p);
  for (const t of s.templates) migrate(t.p);
  let key =
    Object.keys(s.days)
      .filter((k) => k <= today)
      .sort()
      .pop() || today;
  s.days[key] ??= plan();
  while (key <= today) {
    const target = (s.days[next(key)] ??= plan());
    syncDaily(s.days[key], target);
    key = next(key);
  }
  return s;
}
