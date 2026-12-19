import { createClient } from "@supabase/supabase-js";
import { fresh, guest, roll, type State } from "./model.ts";
import { reconcile, same, EditConflict } from "./reconcile.ts";

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;

type Row = { revision: number; data: State };
type Phase =
  | "guest"
  | "saved"
  | "saving"
  | "offline"
  | "error"
  | "conflict"
  | "local-error";
type View = { state: State; phase: Phase; external: number };
async function read(user: string): Promise<Row | null> {
  const { data, error } = await db!
    .from("plans")
    .select("revision,data")
    .eq("owner", user)
    .abortSignal(AbortSignal.timeout(15000))
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function loadPlans(user: string, displayName: string) {
  if (!user) {
    const stored = localStorage.getItem("earn");
    const state = roll(stored ? JSON.parse(stored) : guest());
    return new Plans("", { data: state, revision: 0 });
  }
  const row = await read(user);
  const first = fresh();
  first.name = displayName.trim().slice(0, 22) || "there";
  return new Plans(user, row ?? { data: first, revision: 0 });
}

// One instance per authenticated mount. Only one read or write runs at a time.
// Supabase Realtime prompts a revision check. A conditional update also protects
// against changes made while this device was offline or submitting an edit.
export class Plans {
  private listeners = new Set<() => void>();
  private active = false;
  private running = false;
  private dirty = false;
  private refresh = false;
  private live = false;
  private lastRead = 0;
  private pendingKey: string;
  private view: View;
  private conflictRow?: Row;

  constructor(
    readonly user: string,
    private base: Row,
  ) {
    this.pendingKey = "earn:pending:" + url + ":" + user;
    const state = roll(structuredClone(base.data));
    this.view = { state, phase: user ? "saved" : "guest", external: 0 };
    if (!user) return;
    const stored = sessionStorage.getItem(this.pendingKey);
    if (stored) {
      const pending = JSON.parse(stored);
      try {
        this.view.state = roll(
          structuredClone(reconcile(pending.before, pending.after, base.data)),
        );
      } catch (error) {
        if (!(error instanceof EditConflict)) throw error;
        this.view.state = roll(pending.after);
        this.conflictRow = base;
        this.view.phase = "conflict";
        return;
      }
    }
    this.dirty = !base.revision || !same(this.view.state, base.data);
    if (this.dirty) this.view.phase = "saving";
    else sessionStorage.removeItem(this.pendingKey);
  }
  snapshot = () => this.view;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private emit(phase: Phase, state = this.view.state, external = false) {
    this.view = {
      phase,
      state,
      external: this.view.external + Number(external),
    };
    this.listeners.forEach((fn) => fn());
  }
  private backup() {
    if (!this.active) return;
    // Unsaved edits survive reload in this tab, scoped to project and account.
    try {
      if (this.dirty)
        sessionStorage.setItem(
          this.pendingKey,
          JSON.stringify({ before: this.base.data, after: this.view.state }),
        );
      else sessionStorage.removeItem(this.pendingKey);
    } catch {
      // In-memory retries and the unload warning still protect a full tab.
    }
  }
  save = (state: State) => {
    if (!this.active || this.conflictRow) return;
    if (!this.user) {
      try {
        localStorage.setItem("earn", JSON.stringify(state));
        this.emit("guest", state);
      } catch {
        this.emit("local-error", state);
      }
      return;
    }
    this.dirty = true;
    this.emit("saving", structuredClone(state));
    this.backup();
    void this.run();
  };
  sync = () => {
    if (!this.user || !this.active || this.conflictRow) return;
    this.refresh = true;
    void this.run();
  };
  get pending() {
    return this.dirty || !!this.conflictRow;
  }

  useCloud = () => {
    if (!this.conflictRow) return;
    this.base = this.conflictRow;
    this.conflictRow = undefined;
    this.dirty = false;
    this.backup();
    const next = roll(structuredClone(this.base.data));
    this.dirty = !same(next, this.base.data);
    this.emit(this.dirty ? "saving" : "saved", next, true);
    this.sync();
  };
  private receive(row: Row) {
    if (!this.active || row.revision <= this.base.revision) return;
    let updated: State;
    try {
      updated = this.dirty
        ? reconcile(this.base.data, this.view.state, row.data)
        : row.data;
    } catch (error) {
      if (!(error instanceof EditConflict)) throw error;
      this.conflictRow = row;
      this.emit("conflict");
      return;
    }
    this.base = row;
    const state = roll(structuredClone(updated));
    this.dirty = !same(row.data, state);
    this.emit(
      this.dirty ? "saving" : "saved",
      state,
      !same(this.view.state, state),
    );
    this.backup();
  }
  private async run() {
    if (this.running || !this.active || this.conflictRow) return;
    this.running = true;
    try {
      let attempts = 0;
      while (this.active && !this.conflictRow && (this.dirty || this.refresh)) {
        if (!navigator.onLine) {
          this.emit("offline");
          break;
        }
        if (this.dirty) {
          const data = this.view.state,
            revision = this.base.revision + 1;
          const query = db!.from("plans");
          const write = this.base.revision
            ? query
                .update({ data, revision })
                .eq("owner", this.user)
                .eq("revision", this.base.revision)
            : query.insert({ owner: this.user, data, revision });
          const result = await write
            .select("revision")
            .abortSignal(AbortSignal.timeout(15000))
            .maybeSingle();
          if (!this.active) return;
          if (
            result.error &&
            !(result.error.code === "23505" && !this.base.revision)
          )
            throw result.error;
          if (!result.data) {
            // A competing save won. Rebase our changes instead of overwriting it.
            if (++attempts > 4) throw new Error("Busy");
            const latest = await read(this.user);
            if (!latest || latest.revision <= this.base.revision)
              throw new Error("Missing cloud plan");
            this.receive(latest);
            continue;
          }
          this.base = { data, revision };
          this.dirty = data !== this.view.state;
          this.backup();
          this.emit(this.dirty ? "saving" : "saved");
        } else {
          this.refresh = false;
          const result = await db!
            .from("plans")
            .select("revision")
            .eq("owner", this.user)
            .abortSignal(AbortSignal.timeout(15000))
            .maybeSingle();
          if (result.error || !result.data)
            throw new Error("Could not read revision");
          if (result.data.revision > this.base.revision) {
            const row = await read(this.user);
            if (!row) throw new Error("Missing cloud plan");
            this.receive(row);
          }
          this.lastRead = Date.now();
          if (
            this.active &&
            !this.dirty &&
            !this.conflictRow &&
            this.view.phase !== "saved"
          )
            this.emit("saved");
        }
      }
    } catch {
      if (this.active) this.emit(navigator.onLine ? "error" : "offline");
    } finally {
      this.running = false;
    }
  }
  start = () => {
    this.active = true;
    if (!this.user) {
      this.save(this.view.state);
      return () => {
        this.active = false;
      };
    }
    const notify = () => this.sync();
    const resume = () => {
      if (!document.hidden) this.sync();
    };
    const channel = db!.channel("plans-" + this.user);
    const rule = {
      schema: "public",
      table: "plans",
      filter: "owner=eq." + this.user,
    };
    channel
      .on("postgres_changes", { ...rule, event: "INSERT" }, notify)
      .on("postgres_changes", { ...rule, event: "UPDATE" }, notify);
    channel.subscribe((status) => {
      this.live = status === "SUBSCRIBED";
      if (this.live) notify();
    });
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        (this.dirty ||
          this.view.phase !== "saved" ||
          !this.live ||
          Date.now() - this.lastRead > 55000)
      )
        this.sync();
    }, 5000);
    const unload = (e: BeforeUnloadEvent) => {
      if (this.pending) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("online", notify);
    window.addEventListener("offline", notify);
    window.addEventListener("focus", notify);
    document.addEventListener("visibilitychange", resume);
    this.sync();
    return () => {
      this.active = false;
      clearInterval(timer);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("online", notify);
      window.removeEventListener("offline", notify);
      window.removeEventListener("focus", notify);
      document.removeEventListener("visibilitychange", resume);
      void db!.removeChannel(channel);
    };
  };
}
