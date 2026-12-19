import { date, guest, plan, roll, type Plan, type State } from "./model.ts";

const normalize = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();
const hasPlan = (p: Plan) =>
  p.strict ||
  p.committed ||
  p.tasks.length + p.perks.length + p.skip.length + p.log.length > 0;

// A guest may have customized the demo. Exclude only untouched initial examples.
function removeExamples(source: State) {
  const first = source.days[source.start];
  if (!source.sample || !first || first.strict || first.committed) return 0;
  const demo = guest();
  const examples = demo.days[demo.start].tasks;
  const original = first.tasks.length;
  first.tasks = first.tasks.filter(
    (t) =>
      first.perks.some((r) => r.links.includes(t.id)) ||
      !examples.some(
        (e) =>
          e.name === t.name &&
          e.xp === t.xp &&
          e.done === t.done &&
          e.time === t.time &&
          !t.desc &&
          !t.daily,
      ),
  );
  return original - first.tasks.length;
}

function checkPlan(p: Plan) {
  if (
    typeof p.strict !== "boolean" ||
    typeof p.committed !== "boolean" ||
    !Array.isArray(p.tasks) ||
    !Array.isArray(p.perks) ||
    new Set(p.tasks.map((t) => t.id)).size !== p.tasks.length ||
    new Set(p.perks.map((r) => r.id)).size !== p.perks.length ||
    !Array.isArray(p.log) ||
    !Array.isArray(p.skip) ||
    !p.log.every((x) => typeof x === "string") ||
    !p.skip.every((x) => typeof x === "string") ||
    p.tasks.some(
      (t) =>
        typeof t.id !== "string" ||
        !t.id ||
        typeof t.name !== "string" ||
        ![10, 30, 50].includes(t.xp) ||
        typeof t.done !== "boolean" ||
        typeof t.daily !== "boolean" ||
        typeof t.desc !== "string" ||
        typeof t.time !== "string" ||
        (t.time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)),
    ) ||
    p.perks.some(
      (r) =>
        typeof r.id !== "string" ||
        !r.id ||
        typeof r.name !== "string" ||
        typeof r.rule !== "string" ||
        typeof r.minutes !== "string" ||
        typeof r.used !== "boolean" ||
        !Array.isArray(r.links) ||
        !r.links.every((id) => typeof id === "string") ||
        !Number.isInteger(r.icon) ||
        r.icon < 0 ||
        r.icon > 9,
    )
  )
    throw new Error("Invalid guest plan");
}

function validate(source: State) {
  if (
    !source.days ||
    typeof source.days !== "object" ||
    Array.isArray(source.days) ||
    !Array.isArray(source.templates) ||
    typeof source.name !== "string"
  )
    throw new Error("Invalid guest data");
  for (const key of [...Object.keys(source.days), source.start]) {
    if (
      !/^20\d\d-\d\d-\d\d$/.test(key) ||
      date(0, new Date(key + "T12:00")) !== key
    )
      throw new Error("Invalid guest date");
  }
  for (const p of Object.values(source.days)) checkPlan(p);
  for (const t of source.templates) {
    if (typeof t.name !== "string") throw new Error("Invalid template");
    checkPlan(t.p);
  }
}

async function fingerprint(source: State) {
  const bytes = new TextEncoder().encode(JSON.stringify(source));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export async function previewGuest(account: State, raw: string) {
  const source: State = JSON.parse(raw);
  validate(source);
  // Bound work before expanding recurrences from a backup file.
  const keys = Object.keys(source.days)
    .filter((k) => k <= date())
    .sort();
  const last = keys.at(-1);
  if (last) {
    const gap = (Date.parse(date()) - Date.parse(last)) / 86400000;
    if (
      gap * (source.days[last].tasks.filter((t) => t.daily).length + 1) >
      50000
    )
      throw new Error("Backup too large");
  }
  // Remember the backup, even if the user later renames or deletes imported entries.
  const token = await fingerprint(source);
  if (account.guestImports?.includes(token)) return null;
  const examples = removeExamples(source);
  roll(source);
  const merged = structuredClone(account);
  const days: string[] = [];
  let tasks = 0,
    perks = 0,
    templates = 0,
    skipped = 0,
    protectedDays = 0;
  for (const [key, p] of Object.entries(source.days)) {
    if (!hasPlan(p)) continue;
    const before = account.days[key] ?? plan();
    // Never combine strict plans or recompute legacy history based on additional tasks.
    if (
      hasPlan(before) &&
      (before.strict ||
        p.strict ||
        before.perks.some((r) => r.rule !== "Manual") ||
        p.perks.some((r) => r.rule !== "Manual"))
    ) {
      protectedDays++;
      continue;
    }
    let target = p;
    if (hasPlan(before)) {
      target = merged.days[key];
      const blocked = new Set<string>(before.skip);
      const existingNames = new Set(before.tasks.map((t) => normalize(t.name)));
      const existingIds = new Set(before.tasks.map((t) => t.id));
      for (const task of p.tasks) {
        if (
          existingIds.has(task.id) ||
          blocked.has(task.id) ||
          existingNames.has(normalize(task.name))
        ) {
          blocked.add(task.id);
          skipped++;
        } else target.tasks.push(task);
      }
      for (const perk of p.perks) {
        if (
          before.perks.some((r) => r.id === perk.id) ||
          perk.links.some((id) => blocked.has(id) || existingIds.has(id))
        ) {
          skipped++;
        } else target.perks.push(perk);
      }
      for (const line of p.log)
        if (!target.log.includes(line)) target.log.push(line);
      for (const id of p.skip)
        if (!existingIds.has(id) && !target.skip.includes(id))
          target.skip.push(id);
    }
    if (JSON.stringify(before) === JSON.stringify(target)) continue;
    merged.days[key] = target;
    tasks += target.tasks.length - before.tasks.length;
    perks += target.perks.length - before.perks.length;
    days.push(key);
  }
  const names = new Set(account.templates.map((t) => normalize(t.name)));
  for (const t of source.templates) {
    if (names.has(normalize(t.name))) skipped++;
    else {
      merged.templates.push(t);
      templates++;
    }
  }
  if (days.length || templates) {
    merged.guestImports = [...(account.guestImports ?? []), token];
    merged.start = [account.start, ...days].sort()[0];
  }
  return {
    merged,
    days: days.sort(),
    tasks,
    perks,
    templates,
    examples,
    skipped,
    protectedDays,
  };
}
