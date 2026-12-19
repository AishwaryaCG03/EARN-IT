// Browser integration against isolated GoTrue and PostgREST fixtures (no live accounts).
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { setTimeout as delay } from "node:timers/promises";
const base = process.env.BASE || "http://localhost:4511";
const host = "sync-test.supabase.co";
const plans = new Map(),
  accounts = new Map(),
  sessions = new Map(),
  errors = [];
let staleWrites = 0,
  gate;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const alice = "alice@example.test",
  bob = "bob@example.test";
const pass = "Testing-only!400",
  btn = (p, name) => p.getByRole("button", { name, exact: true }).first();
const sockets = new Map(),
  realtime = !!process.env.REALTIME;
function realtimeFixture(ws) {
  if (!realtime) return ws.close();
  ws.onClose(() => sockets.delete(ws));
  ws.onMessage((raw) => {
    const [join, ref, topic, event, body] = JSON.parse(raw.toString());
    const response = {};
    if (event === "phx_join") {
      const user = sessions.get("Bearer " + body.access_token);
      if (!user) return errors.push("Realtime lacks owner session");
      response.postgres_changes = body.config.postgres_changes.map((f, i) => {
        if (f.filter !== "owner=eq." + user.id)
          errors.push("Unexpected subscription filter");
        return { ...f, id: i + 1 };
      });
      sockets.set(ws, {
        owner: user.id,
        join,
        topic,
        filters: response.postgres_changes,
      });
    }
    if (event === "phx_leave") sockets.delete(ws);
    if (ref)
      ws.send(
        JSON.stringify([
          join,
          ref,
          topic,
          "phx_reply",
          { status: "ok", response },
        ]),
      );
  });
}
function notify(row, type) {
  for (const [ws, { owner, join, topic, filters }] of sockets) {
    if (owner !== row.owner) continue;
    const ids = filters
      .filter((f) => f.event === "*" || f.event === type)
      .map((f) => f.id);
    const data = {
      type,
      schema: "public",
      table: "plans",
      columns: [],
      record: row,
      old_record: {},
      commit_timestamp: new Date().toISOString(),
    };
    ws.send(
      JSON.stringify([join, null, topic, "postgres_changes", { ids, data }]),
    );
  }
}
async function mock(route) {
  const request = route.request(),
    url = new URL(request.url()),
    path = url.pathname,
    h = request.headers(),
    q = url.searchParams,
    body = request.postDataJSON() || {},
    method = request.method();
  const headers = {
    "access-control-allow-origin": base,
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS,PATCH",
  };
  const reply = (json, status = 200) =>
    route.fulfill({ json, status, headers });
  if (method === "OPTIONS") return reply({});
  if (process.env.DEBUG) console.log(method, path, url.search);
  assert.equal(h.apikey, "sb_publishable_example_test");
  if (path === "/auth/v1/signup" || path === "/auth/v1/token") {
    if (body.password === "Invalid password")
      return reply(
        {
          error_code: "invalid_credentials",
          message: "Invalid login credentials",
        },
        400,
      );
    assert.equal(body.password, pass);
    const email = body.email;
    if (path.endsWith("signup")) {
      assert(!accounts.has(email));
      accounts.set(email, {
        id: crypto.randomUUID(),
        email,
        role: "authenticated",
        aud: "authenticated",
        user_metadata: body.data || {},
      });
    }
    const user = accounts.get(email);
    assert(user, "Unexpected account login");
    if (path.endsWith("signup") && email === alice) return reply(user); // confirmation required
    const token = crypto.randomUUID();
    sessions.set("Bearer " + token, user);
    return reply({
      user,
      token_type: "bearer",
      access_token: token,
      refresh_token: crypto.randomUUID(),
      expires_in: 3600,
    });
  }
  const user = sessions.get(h.authorization);
  assert(user, "Unauthorized " + path);
  if (path === "/auth/v1/user") return reply(user);
  if (path === "/auth/v1/logout") {
    assert.equal(q.get("scope"), "local");
    sessions.delete(h.authorization);
    return reply({});
  }
  assert.equal(path, "/rest/v1/plans");
  const id = user.id;
  if (method === "POST") assert.equal(body.owner, id);
  else assert.equal(q.get("owner"), "eq." + id);
  if (method === "PATCH" && gate) await gate;
  const prior = plans.get(id);
  let row = prior;
  if (method === "POST" && prior)
    return reply({ code: "23505", message: "Duplicate owner" }, 409);
  if (method === "PATCH" && q.get("revision") !== "eq." + prior?.revision) {
    staleWrites++;
    row = null;
  } else if (method !== "GET") {
    assert.equal(body.revision, (prior?.revision ?? 0) + 1);
    row = { ...prior, ...body };
    assert.equal(row.owner, id);
    plans.set(id, row);
    notify(row, prior ? "UPDATE" : "INSERT");
  }
  const filtered =
    row && q.has("select") && q.get("select") !== "*"
      ? Object.fromEntries(
          q
            .get("select")
            .split(",")
            .map((k) => [k, row[k]]),
        )
      : row;
  if (h.accept?.includes("object+json"))
    return row
      ? reply(filtered)
      : reply(
          {
            code: "PGRST116",
            message: "No rows",
            details: "The result contains 0 rows",
          },
          406,
        );
  return reply(row ? [filtered] : []);
}
async function device(width) {
  const ctx = await browser.newContext({
    viewport: { width, height: 844 },
    serviceWorkers: "block",
  });
  await ctx.routeWebSocket("wss://" + host + "/**", realtimeFixture);
  await ctx.route("https://" + host + "/**", async (r) => {
    try {
      await mock(r);
    } catch (e) {
      errors.push(e);
      console.error(e);
      await r.abort().catch(() => {});
    }
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(12500);
  p.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  await p.goto(base);
  return p;
}
async function account(p, email, signup = false) {
  await btn(p, "Settings").click();
  await btn(p, signup ? "Sign up" : "Log in").click();
  const d = p.getByRole("dialog");
  await d.getByLabel("Email", { exact: true }).fill(email);
  await d.getByLabel("Password", { exact: true }).fill(pass);
  await btn(d, signup ? "Create account" : "Log in").click();
  if (signup && email === alice) {
    await d.getByText(/confirmation link/).waitFor();
    await d.getByLabel("Password", { exact: true }).fill("Invalid password");
    await btn(d, "Log in").click();
    await d.getByRole("alert").waitFor();
    assert.equal(plans.size, 0);
    await d.getByLabel("Password", { exact: true }).fill(pass);
    await btn(d, "Log in").click();
  }
  await d.waitFor({ state: "hidden" });
  await btn(p, "Settings").click();
  await btn(p, "Sign out").waitFor();
  await btn(p, "Today").click();
}
async function signout(p) {
  await btn(p, "Settings").click();
  await btn(p, "Sign out").click();
  await btn(p, "Settings").click();
  await btn(p, "Log in").waitFor();
  await btn(p, "Today").click();
}
async function add(p, name) {
  await btn(p, "Add Mission").click();
  await p.getByPlaceholder("Mission name").fill(name);
  await p.getByPlaceholder("Privilege name").fill(name + " treat");
  await btn(p, "Save").click();
}
const find = (p, name) =>
  p.getByRole("checkbox", { name: "Complete " + name, exact: true });
async function checkSaved(email, test) {
  for (let i = 0; i < 75; i++) {
    const data = plans.get(accounts.get(email)?.id)?.data;
    if (data && test(Object.values(data.days).flatMap((d) => d.tasks))) return;
    await delay(100);
  }
  assert.fail("No cloud save for " + email);
}
const desktop = await device(1440),
  phone = await device(375);
try {
  await add(desktop, "Device only");
  await account(desktop, alice, true);
  assert.equal(await find(desktop, "Device only").count(), 0);
  await add(desktop, "Study");
  await checkSaved(alice, (t) => t.some((x) => x.name === "Study"));
  await account(phone, alice);
  await find(phone, "Study").click();
  await checkSaved(alice, (t) => t.some((x) => x.name === "Study" && x.done));
  await desktop.locator(".use").click();
  await phone.locator(".lit").filter({ hasText: "Used" }).waitFor();
  if (realtime) assert.equal(sockets.size, 2);
  console.log(
    "PASS signup, login, restore on second device, live task sync + reward use via",
    realtime ? "Realtime" : "polling",
  );
  await phone.reload();
  await phone.locator(".lit").filter({ hasText: "Used" }).waitFor();
  let release;
  gate = new Promise((resolve) => {
    release = resolve;
  });
  await Promise.all([add(desktop, "Stretch"), add(phone, "Read")]);
  release();
  gate = null;
  await checkSaved(alice, (t) =>
    ["Read", "Stretch", "Study"].every((n) => t.some((x) => x.name === n)),
  );
  await Promise.all([
    find(desktop, "Read").waitFor(),
    find(phone, "Stretch").waitFor(),
  ]);
  assert.ok(staleWrites, "Concurrent edits did not exercise revision check");
  console.log("PASS persisted reload and concurrent changes");
  await signout(phone);
  assert.equal(await find(phone, "Study").count(), 0);
  await account(phone, bob, true);
  assert.equal(await find(phone, "Study").count(), 0);
  await add(phone, "Other");
  await checkSaved(bob, (t) => t.some((x) => x.name === "Other"));
  await signout(phone);
  await account(phone, alice);
  await find(phone, "Study").waitFor();
  assert.equal(await find(phone, "Other").count(), 0);
  await btn(desktop, "Settings").click();
  await btn(desktop, "Review guest data").click();
  await btn(desktop, "Confirm import").click();
  await find(phone, "Device only").waitFor();
  await btn(desktop, "Review guest data").click();
  await desktop.getByText("This copy has already been imported.").waitFor();
  assert.equal(await find(phone, "Device only").count(), 1);
  await phone.context().setOffline(true);
  await add(phone, "Offline");
  await phone.getByText("Retry now").waitFor();
  await phone.context().setOffline(false);
  await checkSaved(alice, (t) => t.some((x) => x.name === "Offline"));
  await btn(desktop, "Today").click();
  await find(desktop, "Offline").waitFor();
  // Two different names for one profile require an explicit resolution.
  const devices = [desktop, phone];
  gate = new Promise((resolve) => {
    release = resolve;
  });
  await Promise.all(
    devices.map(async (p, i) => {
      await btn(p, "Settings").click();
      await p.getByLabel("Display name").fill("Name " + i);
      await btn(p, "Save name").click();
    }),
  );
  release();
  gate = null;
  const loser = await Promise.any(
    devices.map(async (p) => {
      await btn(p, "Load account version").waitFor();
      return p;
    }),
  );
  loser.once("dialog", (dialog) => dialog.accept());
  await btn(loser, "Load account version").click();
  await btn(loser, "Load account version").waitFor({ state: "hidden" });
  console.log(
    "PASS offline retry and explicit resolution for incompatible edits",
  );
  await signout(desktop);
  await find(desktop, "Device only").waitFor();
  assert.equal(await find(desktop, "Study").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS signout, non-owner isolation, guest import, guest preservation and re-login",
  );
} catch (e) {
  for (const p of [desktop, phone])
    console.log((await p.locator("body").innerText()).slice(0, 650));
  throw e;
} finally {
  await browser.close();
}
