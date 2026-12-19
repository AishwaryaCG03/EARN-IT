import React, { useState as use, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { same } from "./reconcile";
import { db, loadPlans, type Plans } from "./account";
import { AccountPanel, AuthDialog, SyncWarning, signOut } from "./AccountUI";
import { useSyncExternalStore, useRef } from "react";
import { motion } from "framer-motion";
import {
  House,
  CloudCheck,
  LogIn,
  CloudOff,
  RefreshCw,
  CalendarDays,
  ChartNoAxesColumn,
  Settings,
  Plus,
  ChevronDown,
  ChevronsUp,
  Flame,
  Target,
  Gift,
  Zap,
  Clock3,
  Repeat2,
  Check,
  LockKeyhole,
  LockKeyholeOpen,
  Gamepad2,
  Clapperboard,
  Camera,
  Pizza,
  Headphones,
  Coffee,
  ShoppingBag,
  Users,
  Book,
  Flag,
  X,
  Ellipsis,
  Trash2,
  Trophy,
  ShieldCheck,
  CalendarCheck,
  ChevronRight,
} from "lucide-react";
import {
  fresh,
  date,
  next,
  mission,
  reward,
  linked,
  assign,
  claim,
  historical,
  syncDaily,
  plan,
  stats,
  status,
  copy,
  roll,
  id,
  type Plan,
} from "./model";
import "@fontsource-variable/inter";
import "./style.css";
const icons = [
  Gamepad2,
  Clapperboard,
  Camera,
  Pizza,
  Headphones,
  Coffee,
  ShoppingBag,
  Users,
  Book,
  Gift,
];
const levels = [
  "Rookie",
  "Focused",
  "Consistent",
  "Disciplined",
  "Unstoppable",
];
const tabs = ["Today", "Tomorrow", "Progress", "Settings"];
const fmt = (
  k: string,
  opt: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  },
) => new Date(k + "T12:00").toLocaleDateString("en-US", opt);
function App({ store, email }: { store: Plans; email: string }) {
  const view = useSyncExternalStore(store.subscribe, store.snapshot);
  const { state: s, phase, external } = view;
  const user = store.user,
    save = store.save;
  const [auth, promptAuth] = use<
      "login" | "signup" | "forgot" | "reset" | null
    >(null),
    [tab, go] = use(0),
    [modal, show] = use(""),
    [msg, say] = use(""),
    [task, T] = use(mission),
    [perk, R] = use(reward),
    [day, D] = use(date),
    [today, now] = use(date),
    [menu, M] = use(false),
    [month, B] = use(0);
  const tomorrow = next(today),
    key = tab === 1 ? tomorrow : today,
    p = s.days[key],
    q = s.days[day] || plan(),
    a = stats(p),
    sorted = [...p.tasks].sort((a, b) => b.xp - a.xp);
  useEffect(store.start, [store]);
  const priorView = useRef(view);
  useEffect(() => {
    const previous = priorView.current;
    priorView.current = view;
    if (previous.external === external || !modal) return;
    // Keep new drafts open when an unrelated change arrives.
    const before = previous.state.days[day] ?? plan();
    if (
      modal === "Mission" &&
      before.strict === q.strict &&
      same(
        before.tasks.find((x) => x.id === task.id),
        q.tasks.find((x) => x.id === task.id),
      ) &&
      same(
        before.perks.find((x) => x.id === perk.id || x.links.includes(task.id)),
        q.perks.find((x) => x.id === perk.id || x.links.includes(task.id)),
      )
    )
      return;
    if (
      modal === "Privilege" &&
      !before.perks.some((x) => x.id === perk.id) &&
      !q.perks.some((x) => x.id === perk.id)
    ) {
      if (
        perk.links.length &&
        (!q.tasks.some((t) => t.id === perk.links[0]) ||
          linked(q, perk.links[0]))
      )
        R({ ...perk, links: [] });
      return;
    }
    show("");
    say("Updated on another device. Reopen to edit the latest version.");
  }, [view, external, modal, q, day, task, perk]);
  useEffect(() => {
    const tick = () => {
      if (today !== date()) {
        show("");
        go(0);
        if (store.snapshot().phase === "conflict") return;
        now(date());
        save(roll(structuredClone(store.snapshot().state)));
      }
    };
    const timer = setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [save, store, today]);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => say(""), 2400);
      return () => clearTimeout(t);
    }
  }, [msg]);
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show("");
        M(false);
      }
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const history = Object.keys(s.days)
    .filter((k) => k <= today)
    .sort();
  let xp = 0,
    best = 0,
    streak = 0,
    prev = "";
  for (const k of history) {
    const z = stats(s.days[k]);
    xp += z.xp;
    if (prev && next(prev) !== k) streak = 0;
    if (z.score === 100) streak++;
    else if (k !== today) streak = 0;
    best = Math.max(streak, best);
    prev = k;
  }
  const level = Math.min(4, Math.floor(xp / 500));
  function open(name: string, t = mission(), r = reward()) {
    D(key);
    T(t);
    R(name === "Mission" ? (linked(p, t.id) ?? reward()) : r);
    M(false);
    show(name);
  }
  function update(k: string, fn: (p: Plan) => void) {
    if (date() !== today || store.snapshot().phase === "conflict") return;
    const data = structuredClone(s),
      dest = data.days[k];
    fn(dest);
    if (k === today) {
      syncDaily(dest, data.days[tomorrow]);
      const earned = dest.perks.find(
        (r) =>
          status(dest, r).open &&
          !r.used &&
          !s.days[k].perks.some(
            (x) => x.id === r.id && status(s.days[k], x).open,
          ),
      );
      if (earned) say("Privilege Earned! · " + earned.name);
    }
    save(data);
    show("");
  }
  const old = q.tasks.find((x) => x.id === task.id),
    existing = q.perks.find((x) => x.id === perk.id);
  const add = (what: string) => (
    <button
      className="square"
      aria-label={"Add " + what}
      onClick={() => open(what)}
    >
      <Plus />
    </button>
  );
  const selectDay = (
    <select
      value={day}
      onChange={(e) => {
        D(e.target.value);
        R({ ...perk, links: [] });
      }}
    >
      <option value={today}>Today</option>
      <option value={tomorrow}>Tomorrow</option>
    </select>
  );
  const duration = (r: ReturnType<typeof reward>) =>
    r.minutes ? (+r.minutes === 60 ? "1 hour" : r.minutes + " min") : "";
  const fields = (
    <fieldset disabled={!!existing && (q.strict || existing.used)}>
      <label>
        Corresponding privilege
        <input
          placeholder="Privilege name"
          value={perk.name}
          required={modal === "Privilege" || !!perk.minutes}
          onChange={(e) => R({ ...perk, name: e.target.value })}
        />
      </label>
      <label>
        Duration in minutes (optional)
        <input
          type="number"
          min={1}
          max={1440}
          placeholder="Minutes"
          value={perk.minutes}
          onChange={(e) => R({ ...perk, minutes: e.target.value })}
        />
      </label>
    </fieldset>
  );
  const choices = q.tasks.filter((t) => !linked(q, t.id));
  function inline(t: typeof task) {
    const r = linked(p, t.id);
    if (!r) return null;
    const ok = status(p, r).open;
    return (
      <motion.span
        className={"inlineReward " + (ok ? "lit" : "")}
        key={String(ok)}
        initial={ok ? { opacity: 0, scale: 0.93 } : false}
        animate={{ opacity: 1, scale: 1 }}
      >
        {ok ? <LockKeyholeOpen size={14} /> : <LockKeyhole size={14} />}
        <span>
          {r.name}
          {r.minutes && " — " + duration(r)}
          {r.used && " · Used"}
        </span>
      </motion.span>
    );
  }
  const list = (
    <div className="grid gap-8 min-[880px]:grid-cols-[1.36fr_1fr]">
      <section>
        <h2>
          <Target />
          {tab ? "Tomorrow’s" : "Today’s"} Missions{" "}
          <small>
            {a.n}/{p.tasks.length}
          </small>
          {add("Mission")}
        </h2>
        {sorted.map((t) => (
          <article key={t.id} className={"task " + (t.done ? "done" : "")}>
            {!tab && (
              <button
                aria-label={"Complete " + t.name}
                role="checkbox"
                aria-checked={t.done}
                className="box"
                onClick={() =>
                  update(key, (d) => {
                    d.tasks.find((x) => x.id === t.id)!.done = !t.done;
                    if (!t.done) say("+" + t.xp + " XP");
                  })
                }
              >
                {t.done && (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                    <Check size={16} strokeWidth={3} />
                  </motion.span>
                )}
              </button>
            )}
            <button
              className="grow text-left min-w-0"
              onClick={() => open("Mission", t)}
            >
              <strong>{t.name}</strong>
              {inline(t)}
              <sub>
                <span
                  style={{
                    color:
                      t.xp === 50
                        ? "#ff737e"
                        : t.xp === 30
                          ? "#ffac59"
                          : "#4cdb9a",
                  }}
                >
                  <Flag fill="currentColor" />
                  {t.xp === 50 ? "High" : t.xp === 30 ? "Medium" : "Low"}
                </span>
                {t.time && (
                  <span>
                    <Clock3 />
                    {new Date(key + "T" + t.time).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                )}
                {t.daily && <Repeat2 />}
              </sub>
            </button>
            <b className="xp">+{t.xp} XP</b>
            <button
              aria-label="Mission options"
              onClick={() => open("Mission", t)}
            >
              <Ellipsis />
            </button>
          </article>
        ))}
        {!sorted.length && (
          <button className="empty" onClick={() => open("Mission")}>
            + Add your first mission
          </button>
        )}
      </section>
      <section>
        <h2>
          <Gift />
          My Privileges{" "}
          <small>
            {a.earned}/{p.perks.length}
          </small>
          {add("Privilege")}
        </h2>
        {p.perks.map((r) => {
          const Icon = icons[r.icon],
            { open: ok } = status(p, r),
            owner = p.tasks.find((t) => t.id === r.links[0]);
          const edit = () =>
            owner ? open("Mission", owner) : open("Privilege", undefined, r);
          return (
            <article key={r.id} className={"perk " + (ok ? "earned" : "")}>
              <button
                className="flex items-center gap-4 w-full text-left"
                onClick={edit}
              >
                <i className={"icon i" + r.icon}>
                  <Icon />
                </i>
                <div className="grow min-w-0">
                  <strong>{r.name}</strong>
                  {r.minutes && (
                    <sub>
                      <Clock3 />
                      {+r.minutes === 60 ? "1 hour" : r.minutes + " min"}
                    </sub>
                  )}
                </div>
                <b className="status">
                  {ok ? <LockKeyholeOpen /> : <LockKeyhole />}
                  {r.used ? "Used" : ok ? "Unlocked" : "Locked"}
                </b>
              </button>
              {ok ? (
                !r.used && (
                  <button
                    className="use"
                    onClick={() =>
                      update(key, (d) => {
                        if (!tab) claim(d, r.id);
                      })
                    }
                  >
                    Mark as used <ChevronRight size={14} />
                  </button>
                )
              ) : (
                <button className="meter" onClick={edit}>
                  {owner ? "Complete " + owner.name : "Choose a mission"}
                  <ChevronRight size={14} />
                </button>
              )}
            </article>
          );
        })}
        {!p.perks.length && (
          <button className="empty" onClick={() => open("Privilege")}>
            + Add a privilege
          </button>
        )}
      </section>
    </div>
  );
  const accountBadge = !db ? null : user ? (
    <button className="accountBadge" onClick={() => go(3)}>
      {phase === "saved" ? (
        <CloudCheck size={16} />
      ) : phase === "saving" ? (
        <RefreshCw size={16} />
      ) : (
        <CloudOff size={16} />
      )}{" "}
      {phase === "saved"
        ? "Synced"
        : phase === "saving"
          ? "Saving…"
          : "Sync paused"}
    </button>
  ) : (
    <button
      className="accountBadge guestLogin"
      aria-label="Open login"
      onClick={() => promptAuth("login")}
    >
      <LogIn size={16} />
      Log in
    </button>
  );
  const profile = (
    <button className="profile" onClick={() => go(3)}>
      <i>{s.name[0].toUpperCase()}</i>
      <div>
        <strong>{s.name}</strong>
        <sub>
          Level {level + 1} · {levels[level]}
        </sub>
      </div>
      <ChevronRight />
    </button>
  );
  const logo = (
    <div className="logo">
      <ChevronsUp strokeWidth={3.6} />
      EARN <em>IT</em>
    </div>
  );
  const startMonth = new Date(today + "T12:00");
  startMonth.setDate(1);
  startMonth.setMonth(startMonth.getMonth() + month);
  return (
    <>
      <aside>
        {logo}
        <nav>
          {tabs.map((x, i) => {
            const Icon = [House, CalendarDays, ChartNoAxesColumn, Settings][i];
            return (
              <button
                key={x}
                className={tab === i ? "active" : ""}
                onClick={() => {
                  go(i);
                  M(false);
                }}
              >
                <Icon />
                {x}
              </button>
            );
          })}
        </nav>
        <footer>
          {accountBadge}
          <div className="flex justify-between text-xs">
            <b className="flex gap-1 items-center text-purple-400">
              <Zap size={15} fill="currentColor" />
              {xp} XP
            </b>
            {level < 4 ? "Level " + (level + 1) : "Max level"}
          </div>
          <div className="track">
            <div
              style={{ width: (level === 4 ? 100 : (xp % 500) / 5) + "%" }}
            />
          </div>
          {profile}
        </footer>
      </aside>
      <main>
        <div className="mobile">
          {logo}
          {accountBadge}
          {profile}
        </div>
        <header>
          <div>
            <div className="date">
              <CalendarDays size={16} />
              {fmt(key)}
            </div>
            <h1>
              {tab === 0
                ? "Good " +
                  (new Date().getHours() < 12
                    ? "morning"
                    : new Date().getHours() < 18
                      ? "afternoon"
                      : "evening") +
                  ", " +
                  s.name
                : tab === 1
                  ? "Plan Tomorrow"
                  : tabs[tab]}
              <em>.</em>
            </h1>
          </div>
          <div className="relative">
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => M(false)} />
                <div className="menu">
                  <button onClick={() => open("Mission")}>
                    <Target />
                    Mission
                  </button>
                  <button onClick={() => open("Privilege")}>
                    <Gift />
                    Privilege
                  </button>
                </div>
              </>
            )}
            <button
              className="primary add"
              aria-label="Add new"
              onClick={() => M(!menu)}
            >
              <Plus />
              <span>Add new</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <SyncWarning store={store} view={view} />
        <div className="contents" inert={phase === "conflict"}>
          {user &&
            tab === 0 &&
            !s.guestImports?.length &&
            !history.some((k) => s.days[k].tasks.length > 0) && (
              <button className="importHint" onClick={() => go(3)}>
                Already have guest plans? Review them in Settings{" "}
                <ChevronRight size={16} />
              </button>
            )}
          {tab === 0 && (
            <div className="hero">
              <div className="ring">
                <svg viewBox="0 0 150 150">
                  <circle cx="75" cy="75" r="66" />
                  <motion.circle
                    cx="75"
                    cy="75"
                    r="66"
                    pathLength={1}
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: a.score / 100 }}
                    transition={{ duration: 0.8 }}
                  />
                </svg>
                <b>{a.score}%</b>
                <span>Daily progress</span>
              </div>
              <div className="summary">
                <h3>
                  {a.score === 100
                    ? "You earned this."
                    : a.n === 0
                      ? "No shortcuts. Earn it."
                      : p.tasks.length - a.n === 1
                        ? "One mission to go."
                        : "Discipline over motivation."}
                </h3>
                <div className="metrics">
                  {[
                    [Target, a.n + "/" + p.tasks.length, "Missions"],
                    [Flame, streak, "Day streak"],
                    [
                      LockKeyholeOpen,
                      a.earned + "/" + p.perks.length,
                      "Unlocked",
                    ],
                  ].map(([I, n, l]: any) => (
                    <div key={l}>
                      <b>
                        <I />
                        {n}
                      </b>
                      {l}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          {tab === 1 && (
            <section className="panel flex flex-wrap gap-3 items-center mb-7">
              {!p.strict && (
                <>
                  <button
                    onClick={() => {
                      if (confirm("Replace tomorrow with today’s plan?"))
                        update(key, (d) =>
                          Object.assign(d, copy(s.days[today]), { log: d.log }),
                        );
                    }}
                  >
                    Copy today
                  </button>
                  <button onClick={() => show("Templates")}>Templates</button>
                </>
              )}
              <button
                className="primary ml-auto"
                disabled={!p.tasks.length || p.strict}
                onClick={() => show("Review plan")}
              >
                <CalendarCheck />
                {p.strict
                  ? "Strict plan committed"
                  : p.committed
                    ? "Review commitment"
                    : "Commit to Tomorrow"}
              </button>
            </section>
          )}
          {tab < 2 && (
            <>
              {list}
              {p.strict && (
                <button
                  className="mt-5"
                  onClick={() => open("Emergency override")}
                >
                  <ShieldCheck /> Strict Mode · Emergency override
                </button>
              )}
            </>
          )}
          {tab === 2 && (
            <div className="grid gap-5">
              <section className="panel">
                <h2>
                  <Trophy />
                  Level {level + 1} · {levels[level]}
                </h2>
                {xp} XP ·{" "}
                {level < 4
                  ? 500 - (xp % 500) + " XP to next level"
                  : "Max level"}
                <p>
                  Current streak {streak} · Personal best {best} days
                </p>
                <p>Complete every mission to build your streak.</p>
                <div className="flex gap-4 flex-wrap">
                  {[
                    [xp > 0, "First mission"],
                    [best >= 1, "Perfect day"],
                    [best >= 7, "Perfect week"],
                    [xp >= 1000, "1,000 XP"],
                  ].map(([yes, title]) => (
                    <b
                      className={yes ? "text-green-400" : "text-zinc-500"}
                      key={String(title)}
                    >
                      ✦ {title}
                    </b>
                  ))}
                </div>
              </section>
              <div className="grid md:grid-cols-2 gap-5">
                <section className="panel">
                  <h2>Last 7 days</h2>
                  <div className="flex justify-between items-end text-xs">
                    {Array.from({ length: 7 }, (_, i) => {
                      let k = next(today, i - 6),
                        n = stats(s.days[k] || plan()).score;
                      return (
                        <div className="text-center" key={k}>
                          {n}%
                          <div
                            style={{ height: n + 3 }}
                            className="rounded bg-violet-500 my-2"
                          />
                          {fmt(k, { weekday: "short" })}
                        </div>
                      );
                    })}
                  </div>
                </section>
                <section className="panel">
                  <h2>
                    <button onClick={() => B(month - 1)}>‹</button>
                    {fmt(date(0, startMonth), {
                      month: "long",
                      year: "numeric",
                    })}
                    <button disabled={!month} onClick={() => B(month + 1)}>
                      ›
                    </button>
                  </h2>
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from(
                      {
                        length: new Date(
                          startMonth.getFullYear(),
                          startMonth.getMonth() + 1,
                          0,
                        ).getDate(),
                      },
                      (_, i) => {
                        let k = date(i, startMonth),
                          n = stats(s.days[k] || plan()).score;
                        return (
                          <div
                            key={k}
                            title={k + " · " + n + "%"}
                            className="text-center text-xs rounded py-1"
                            style={{
                              gridColumnStart: i
                                ? undefined
                                : startMonth.getDay() + 1,
                              background: n
                                ? "rgba(140,78,255," + (0.22 + n * 0.007) + ")"
                                : "#26262c",
                            }}
                          >
                            {i + 1}
                          </div>
                        );
                      },
                    )}
                  </div>
                </section>
              </div>
              <h2>Daily history</h2>
              {history.reverse().map((k) => {
                const d = s.days[k],
                  z = stats(d),
                  past = k !== today;
                return (
                  <details key={k} className="panel">
                    <summary>
                      {fmt(k)} · {z.score}% · {z.xp} XP
                    </summary>
                    <p>
                      {z.n} completed · {d.tasks.length - z.n}{" "}
                      {past ? "missed" : "pending"} · {z.earned} privileges
                      earned · {d.perks.length - z.earned}{" "}
                      {past ? "missed" : "locked"}
                    </p>
                    {d.tasks.map((t) => (
                      <p key={t.id}>
                        {t.name} ·{" "}
                        {t.done ? "Completed" : past ? "Incomplete" : "Pending"}{" "}
                        {past && !t.done && (
                          <button
                            onClick={() => {
                              D(today);
                              T({
                                ...t,
                                id: id(),
                                daily: false,
                                inherited: false,
                              });
                              R(reward());
                              show("Mission");
                            }}
                          >
                            Reschedule
                          </button>
                        )}
                      </p>
                    ))}
                    {d.perks.map((r) => (
                      <p key={r.id}>
                        {r.name} ·{" "}
                        {r.used
                          ? "Used"
                          : historical(d, r)
                            ? past
                              ? "Expired"
                              : "Earned"
                            : past
                              ? "Missed · Expired"
                              : "Locked"}
                      </p>
                    ))}
                    {d.log.map((l, i) => (
                      <p key={i}>{l}</p>
                    ))}
                  </details>
                );
              })}
            </div>
          )}
          {tab === 3 && (
            <div className="grid gap-5">
              <AccountPanel
                store={store}
                view={view}
                email={email}
                open={promptAuth}
              />
              <form
                className="panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = String(
                    new FormData(e.currentTarget).get("name"),
                  ).trim();
                  if (name) {
                    save({ ...s, name });
                    say("Profile updated");
                  }
                }}
              >
                <h2>Profile</h2>
                <label>
                  Display name
                  <input
                    name="name"
                    key={s.name}
                    defaultValue={s.name}
                    required
                    maxLength={22}
                  />
                </label>
                <button className="primary">Save name</button>
              </form>
              <section className="panel">
                <h2>Self-accountability</h2>
                <p>
                  EARN IT tracks your choices. Blocking external apps or
                  real-world activities requires additional device integrations.
                  Time allowances are self-managed.
                </p>
                <p>
                  Plans activate at local midnight (
                  {Intl.DateTimeFormat().resolvedOptions().timeZone}). Enable
                  Strict Mode when committing tomorrow’s plan.
                </p>
                {!user &&
                  s.sample &&
                  !Object.values(s.days).some(
                    (d) => d.strict || d.log.length,
                  ) && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Erase all guest plans, edits, templates and history?",
                          )
                        )
                          save(roll({ ...fresh(), name: s.name }));
                      }}
                    >
                      Clear example and all guest data
                    </button>
                  )}
              </section>
            </div>
          )}
        </div>
      </main>
      {auth && <AuthDialog initial={auth} onClose={() => promptAuth(null)} />}
      {modal && phase !== "conflict" && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="dialog panel"
            role="dialog"
            aria-modal="true"
          >
            <h2>
              {modal === "Mission"
                ? old
                  ? "Edit mission"
                  : "Add mission"
                : modal === "Privilege"
                  ? existing
                    ? "Privilege details"
                    : "Add privilege"
                  : modal}
              <button
                className="ml-auto"
                aria-label="Close"
                onClick={() => show("")}
              >
                <X />
              </button>
            </h2>
            {modal === "Mission" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (task.name.trim())
                    update(day, (d) => {
                      const saved = {
                        ...task,
                        name: task.name.trim(),
                        inherited: false,
                      };
                      if (!existing?.used && !(existing && q.strict))
                        assign(d, task.id, perk);
                      d.tasks = old
                        ? d.tasks.map((t) => (t.id === task.id ? saved : t))
                        : [...d.tasks, saved];
                    });
                }}
              >
                <input
                  autoFocus
                  placeholder="Mission name"
                  required
                  disabled={!!old && q.strict}
                  value={task.name}
                  onChange={(e) => T({ ...task, name: e.target.value })}
                />
                {!old && selectDay}
                <label>
                  Priority
                  <select
                    value={task.xp}
                    onChange={(e) => T({ ...task, xp: +e.target.value })}
                  >
                    {[50, 30, 10].map((x, i) => (
                      <option
                        disabled={q.strict && old && old.xp > x}
                        key={x}
                        value={x}
                      >
                        {["High", "Medium", "Low"][i]} · {x} XP
                      </option>
                    ))}
                  </select>
                </label>
                {fields}
                <details className="extra">
                  <summary>More options</summary>
                  <label>
                    Description
                    <input
                      disabled={!!old && q.strict}
                      value={task.desc}
                      onChange={(e) => T({ ...task, desc: e.target.value })}
                    />
                  </label>
                  <label>
                    Deadline
                    <input
                      type="time"
                      disabled={!!old && q.strict}
                      value={task.time}
                      onChange={(e) => T({ ...task, time: e.target.value })}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={task.daily}
                      onChange={() => T({ ...task, daily: !task.daily })}
                    />{" "}
                    Repeat daily
                  </label>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {icons.map((I, i) => (
                      <button
                        aria-label={"Icon " + (i + 1)}
                        disabled={!!existing && (q.strict || perk.used)}
                        type="button"
                        key={i}
                        className={i === perk.icon ? "active square" : "square"}
                        onClick={() => R({ ...perk, icon: i })}
                      >
                        <I />
                      </button>
                    ))}
                  </div>
                </details>
                <div className="flex justify-between">
                  <button className="primary">
                    {old ? "Save changes" : "Save"}
                  </button>
                  {old && !q.strict && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          confirm(
                            "Delete this mission and its unused privilege?",
                          )
                        )
                          update(day, (d) => {
                            d.perks = d.perks.filter(
                              (r) => r.used || r.links[0] !== task.id,
                            );
                            d.skip.push(task.id);
                            d.tasks = d.tasks.filter((t) => t.id !== task.id);
                          });
                      }}
                    >
                      <Trash2 />
                      Delete
                    </button>
                  )}
                </div>
              </form>
            )}
            {modal === "Privilege" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const tid = perk.links[0];
                  if (
                    !perk.used &&
                    perk.name.trim() &&
                    choices.some((t) => t.id === tid) &&
                    !(existing && q.strict)
                  )
                    update(day, (d) => {
                      assign(d, tid, perk);
                      d.tasks.find((t) => t.id === tid)!.inherited = false;
                    });
                }}
              >
                {!existing && selectDay}
                {fields}
                {perk.used ? (
                  <p>Already used.</p>
                ) : existing && q.strict ? (
                  <p>Strict Mode protects this privilege.</p>
                ) : (
                  <>
                    {choices.length ? (
                      <>
                        <label>
                          Mission
                          <select
                            required
                            value={perk.links[0] || ""}
                            onChange={(e) =>
                              R({ ...perk, links: [e.target.value] })
                            }
                          >
                            <option value="">Choose a mission</option>
                            {choices.map((t) => (
                              <option value={t.id} key={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="primary">Save</button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="primary"
                        onClick={() => {
                          T(mission());
                          show("Mission");
                        }}
                      >
                        Add a mission
                      </button>
                    )}
                    {existing && (
                      <button
                        type="button"
                        className="mt-4"
                        onClick={() => {
                          if (confirm("Delete privilege?"))
                            update(day, (d) => {
                              d.perks = d.perks.filter((r) => r.id !== perk.id);
                            });
                        }}
                      >
                        Delete privilege
                      </button>
                    )}
                  </>
                )}
              </form>
            )}
            {modal === "Templates" && (
              <>
                <button
                  className="primary"
                  onClick={() => {
                    let name = prompt("Name this routine");
                    if (name) {
                      save({
                        ...s,
                        templates: [...s.templates, { name, p: copy(p) }],
                      });
                      show("");
                    }
                  }}
                >
                  Save tomorrow as template
                </button>
                {s.templates.map((t, i) => (
                  <button
                    className="block mt-4"
                    key={i}
                    onClick={() => {
                      if (confirm("Replace tomorrow with this routine?"))
                        update(key, (d) =>
                          Object.assign(d, copy(t.p), { log: d.log }),
                        );
                    }}
                  >
                    Apply {t.name}
                  </button>
                ))}
              </>
            )}
            {modal === "Review plan" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const strict = new FormData(e.currentTarget).has("strict");
                  update(key, (d) => {
                    d.strict = strict;
                    d.committed = true;
                  });
                  say("Tomorrow committed");
                }}
              >
                {sorted.map((t) => (
                  <p key={t.id}>
                    {t.name} · {t.xp} XP
                  </p>
                ))}
                {p.perks.map((r) => (
                  <p key={r.id}>
                    {r.name} ·{" "}
                    {p.tasks.find((t) => t.id === r.links[0])?.name ||
                      "Unassigned"}
                  </p>
                ))}
                <p>
                  Scheduled for local midnight. Strict Mode prevents deleting or
                  rewriting missions, lowering priorities and changing existing
                  privileges. You can add missions. Emergency overrides are
                  logged.
                </p>
                <label>
                  <input type="checkbox" name="strict" />
                  Enable Strict Mode
                </label>
                <button className="primary">Commit to Tomorrow</button>
              </form>
            )}
            {modal === "Emergency override" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = String(
                    new FormData(e.currentTarget).get("reason"),
                  ).trim();
                  if (reason)
                    update(day, (d) => {
                      d.strict = false;
                      d.log.push(
                        "Override · " +
                          new Date().toLocaleString() +
                          " · " +
                          reason,
                      );
                    });
                }}
              >
                <p>
                  Disable Strict Mode for this plan and record the reason in
                  history.
                </p>
                <input name="reason" required placeholder="Reason" />
                <button className="primary">Record override</button>
              </form>
            )}
          </motion.div>
        </div>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  );
}

type Identity = { id: string; email: string; name: string };
const anonymous: Identity = { id: "", email: "", name: "" };
function Root() {
  const [identity, identify] = use<Identity | null>(db ? null : anonymous);
  const [store, connect] = use<Plans | null>(null);
  const [retry, again] = use(0);
  const [problem, failed] = use(false);
  const [reset, recover] = use(false);
  useEffect(() => {
    if (!db) return;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") recover(true);
      if (!session) recover(false);
      const u = session?.user,
        name = u?.user_metadata?.display_name || u?.user_metadata?.full_name;
      identify((prev) =>
        prev && prev.id === (u?.id || "") && prev.email === (u?.email || "")
          ? prev
          : u
            ? {
                id: u.id,
                email: u.email || "",
                name: typeof name === "string" ? name : "",
              }
            : anonymous,
      );
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!identity) return;
    let active = true;
    connect(null);
    failed(false);
    loadPlans(identity.id, identity.name)
      .then((result) => {
        if (active) connect(result);
      })
      .catch(() => {
        if (active) failed(true);
      });
    return () => {
      active = false;
    };
  }, [identity, retry]);
  if (reset && identity?.id)
    return <AuthDialog initial="reset" onClose={() => recover(false)} />;
  if (problem)
    return (
      <section className="panel startup">
        <h2>Couldn’t load your plans</h2>
        <p>
          {identity?.id
            ? "Check your connection and try again. No guest data has been written to this account."
            : "Check browser storage and try again."}
        </p>
        <div className="flex gap-5">
          <button className="primary" onClick={() => again(retry + 1)}>
            Retry
          </button>
          {identity?.id && (
            <button onClick={() => signOut().catch(() => failed(true))}>
              Sign out
            </button>
          )}
        </div>
      </section>
    );
  if (!store || !identity || identity.id !== store.user)
    return (
      <div role="status" className="startup text-center">
        Loading your plans…
      </div>
    );
  return <App key={identity.id} store={store} email={identity.email} />;
}
createRoot(document.getElementById("root")!).render(<Root />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
