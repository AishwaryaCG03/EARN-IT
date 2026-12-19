import { plan, type State } from "./model.ts";

type Obj = Record<string, unknown>;
function object(x: unknown): x is Obj {
  return !!x && typeof x === "object" && !Array.isArray(x);
}
// jsonb may reorder object keys on a round trip.
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return (
    object(a) &&
    object(b) &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && same(v, b[k]))
  );
}

export class EditConflict extends Error {}
function conflict(): never {
  throw new EditConflict("The same information was edited on two devices.");
}

// Three-way reconciliation relative to the last acknowledged revision.
// Omission of a record means deletion, not an empty update.
function merge(
  base: unknown,
  local: unknown,
  remote: unknown,
  key: string,
): unknown {
  if (same(local, remote) || same(base, local)) return remote;
  if (same(base, remote)) return local;
  if (key === "guestImports" && !base) base = [];
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote)) {
    if (key === "tasks" || key === "perks") {
      const index = (xs: Obj[]) => new Map(xs.map((x) => [x.id, x]));
      const b = index(base),
        l = index(local),
        r = index(remote);
      return [...new Set([...r.keys(), ...l.keys()])].flatMap((id) => {
        const row = merge(b.get(id), l.get(id), r.get(id), "row");
        return row ? [row] : [];
      });
    }
    if (["templates", "guestImports", "log", "skip"].includes(key)) {
      // These collections only grow. Do not silently undo a plan replacement.
      if (
        !base.every(
          (x) =>
            local.some((y) => same(x, y)) && remote.some((y) => same(x, y)),
        )
      )
        conflict();
      return [
        ...remote,
        ...local.filter((x) => !remote.some((y) => same(y, x))),
      ];
    }
  }
  if (!base && /^\d{4}-\d{2}-\d{2}$/.test(key)) base = plan();
  if (object(base) && object(local) && object(remote)) {
    if (
      Object.hasOwn(base, "strict") &&
      (local.strict !== base.strict || remote.strict !== base.strict)
    )
      conflict();
    const fields = new Set([...Object.keys(remote), ...Object.keys(local)]);
    return Object.fromEntries(
      [...fields].flatMap((k) => {
        const v = merge(base[k], local[k], remote[k], k);
        return v === undefined ? [] : [[k, v]];
      }),
    );
  }
  return conflict();
}
export function reconcile(base: State, local: State, remote: State): State {
  const result = merge(base, local, remote, "root") as State;
  for (const p of Object.values(result.days)) {
    const links = new Set<string>();
    for (const r of p.perks) {
      if (r.rule !== "Manual" || !r.links.length) continue;
      const task = r.links[0];
      if (links.has(task) || (!r.used && !p.tasks.some((t) => t.id === task)))
        conflict();
      links.add(task);
    }
  }
  return result;
}
