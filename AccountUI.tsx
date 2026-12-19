import React, { useState, useEffect, type FormEvent } from "react";
import {
  Cloud,
  CloudCheck,
  CloudOff,
  LogIn,
  LogOut,
  RefreshCw,
  X,
  LockKeyhole,
  UserPlus,
} from "lucide-react";
import { db, type Plans } from "./account";
import GuestImport from "./GuestImport";

type Mode = "login" | "signup" | "forgot" | "reset";
type View = ReturnType<Plans["snapshot"]>;
const actions = {
  login: "Log in",
  signup: "Create account",
  forgot: "Send reset link",
  reset: "Update password",
};
const redirect = location.origin + "/";
export function AuthDialog({
  initial,
  onClose,
}: {
  initial: Mode;
  onClose: () => void;
}) {
  const [mode, setMode] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [note, noteSet] = useState(""),
    [email, setEmail] = useState("");
  function change(next: Mode) {
    setMode(next);
    setError("");
    noteSet("");
  }
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [busy, onClose]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db || busy) return;
    const action =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || mode;
    const fields = new FormData(e.currentTarget);
    const password = String(fields.get("password") || ""),
      address = email.trim();
    setBusy(true);
    setError("");
    noteSet("");
    try {
      if (action === "google") {
        const { error } = await db.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: redirect },
        });
        if (error) throw error;
      } else if (action === "link") {
        const { error } = await db.auth.signInWithOtp({
          email: address,
          options: { emailRedirectTo: redirect, shouldCreateUser: false },
        });
        if (error) throw error;
        noteSet("Check your inbox for a one-time login link.");
      } else if (mode === "signup") {
        const name = String(fields.get("name") || "").trim();
        const { error, data } = await db.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: redirect, data: { display_name: name } },
        });
        if (error) throw error;
        if (!data.session) {
          change("login");
          noteSet(
            "Check your inbox for a confirmation link. If you already have an account, log in below.",
          );
        }
      } else if (mode === "forgot") {
        const { error } = await db.auth.resetPasswordForEmail(address, {
          redirectTo: redirect,
        });
        if (error) throw error;
        noteSet(
          "If this email is registered, check your inbox for a reset link.",
        );
      } else if (mode === "reset") {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        onClose();
      } else {
        const { error } = await db.auth.signInWithPassword({
          email: address,
          password,
        });
        if (error) throw error;
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not connect. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const isLogin = mode === "login",
    isSignup = mode === "signup";
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (!busy && e.target === e.currentTarget) onClose();
      }}
    >
      <form
        className="panel dialog authForm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        onSubmit={submit}
      >
        <h2 id="auth-title">
          {isSignup ? <UserPlus /> : <LockKeyhole />}
          {isSignup
            ? "Sign up"
            : isLogin
              ? "Log in"
              : mode === "forgot"
                ? "Reset password"
                : "New password"}
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            className="ml-auto"
            onClick={onClose}
          >
            <X />
          </button>
        </h2>
        {!db ? (
          <p>
            Cloud accounts are not connected on this site yet. Guest plans stay
            in this browser until you sign in and import them.
          </p>
        ) : (
          <fieldset disabled={busy}>
            {(isLogin || isSignup) && (
              <p>
                Use the same account on your phone and laptop to sync missions,
                privileges and progress.
              </p>
            )}
            {note && (
              <p role="status" className="success">
                {note}
              </p>
            )}
            {isSignup && (
              <label>
                Display name (optional)
                <input name="name" maxLength={22} autoComplete="nickname" />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            {mode !== "forgot" && (
              <label>
                {mode === "reset" ? "New password" : "Password"}
                <input
                  key={mode}
                  name="password"
                  type="password"
                  autoFocus={mode === "reset"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  minLength={isLogin ? 1 : 8}
                  placeholder={isLogin ? "" : "At least 8 characters"}
                  required
                />
              </label>
            )}
            {error && (
              <p role="alert" className="failure">
                {error}
              </p>
            )}
            <button type="submit" className="primary w-full">
              {busy ? "Please wait…" : actions[mode]}
            </button>
            {isLogin && (
              <div className="flex flex-wrap justify-between gap-2 mt-4">
                <button type="button" onClick={() => change("forgot")}>
                  Forgot password?
                </button>
                <button
                  type="submit"
                  formNoValidate
                  value="link"
                  disabled={!email.trim()}
                >
                  Email sign-in link
                </button>
              </div>
            )}
            {(isLogin || isSignup) && (
              <button
                type="submit"
                value="google"
                formNoValidate
                className="alt w-full"
              >
                Continue with Google
              </button>
            )}
            {mode !== "reset" && (
              <button
                className="mt-4 mx-auto"
                type="button"
                onClick={() => change(isLogin ? "signup" : "login")}
              >
                {isLogin
                  ? "Sign up"
                  : isSignup
                    ? "Already registered? Log in"
                    : "Back to login"}
              </button>
            )}
          </fieldset>
        )}
      </form>
    </div>
  );
}

export async function signOut() {
  if (!db) return;
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw error;
}
function download(state: View["state"], name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function SyncWarning({ store, view }: { store: Plans; view: View }) {
  const { phase, state } = view;
  if (phase === "local-error")
    return (
      <p role="alert" className="failure">
        Storage full or unavailable. Your latest changes are only in this tab.
      </p>
    );
  if (phase === "conflict")
    return (
      <section role="alert" className="panel syncWarning">
        <h2>Changes need review</h2>
        <p>
          Another device changed the same information. Sync is paused to protect
          both versions. Save a private copy of this tab before loading the
          account version. You can reapply your changes afterwards.
        </p>
        <div className="flex flex-wrap gap-4">
          <button onClick={() => download(state, "earn-it-local-copy.json")}>
            Download this copy
          </button>
          <button
            className="primary"
            onClick={() => {
              if (
                confirm(
                  "Replace unsynced edits in this tab with the latest account data?",
                )
              )
                store.useCloud();
            }}
          >
            Load account version
          </button>
        </div>
      </section>
    );
  if (phase !== "error" && phase !== "offline") return null;
  return (
    <div
      className="syncWarning flex flex-wrap items-center justify-between gap-3"
      role="alert"
    >
      <span>
        <CloudOff size={16} className="inline mr-2" />
        {phase === "error" ? "Sync interrupted." : "Offline."}{" "}
        {store.pending
          ? "Keep this tab open until edits sync."
          : "Showing the last synced copy."}{" "}
        Retrying automatically.
      </span>
      <button onClick={store.sync}>Retry now</button>
    </div>
  );
}
export function AccountPanel({
  store,
  view,
  email,
  open,
}: {
  store: Plans;
  view: View;
  email: string;
  open: (m: Mode) => void;
}) {
  const [issue, setIssue] = useState(""),
    [ending, setEnding] = useState(false);
  const { phase, state } = view;
  if (!store.user)
    return (
      <section className="panel">
        <h2>
          <Cloud />
          Sync across devices
        </h2>
        <p>
          Guest data stays in this browser profile and is visible to anyone
          using it. Sign in to restore your account, then review guest data
          before importing it.
        </p>
        {db ? (
          <div className="flex gap-5 items-center">
            <button className="primary" onClick={() => open("login")}>
              <LogIn />
              Log in
            </button>
            <button onClick={() => open("signup")}>
              <UserPlus />
              Sign up
            </button>
          </div>
        ) : (
          <p className="text-amber-300">
            Cloud accounts are not configured on this site. Guest mode is
            available.
          </p>
        )}
        <details className="extra mt-5">
          <summary>Moving to a different website address?</summary>
          <p>
            Save a private backup of these guest plans. On the other site, log
            in and choose Import a backup in Settings. Keep this file private.
          </p>
          <button onClick={() => download(state, "earn-it-guest.json")}>
            Download guest backup
          </button>
        </details>
      </section>
    );
  return (
    <>
      <section className="panel">
        <h2>
          <Cloud />
          Your account
        </h2>
        <strong>{email}</strong>
        <p role="status" className={phase === "saved" ? "success" : ""}>
          {phase === "saved" ? (
            <>
              <CloudCheck size={16} className="inline mr-2" />
              Synced
            </>
          ) : phase === "saving" ? (
            "Saving changes…"
          ) : (
            "Sync paused"
          )}
        </p>
        <div className="flex items-center flex-wrap gap-6">
          <button
            onClick={store.sync}
            disabled={ending || phase === "conflict"}
          >
            <RefreshCw size={16} />
            Sync now
          </button>
          <button
            disabled={ending || store.pending}
            onClick={async () => {
              setEnding(true);
              try {
                await signOut();
              } catch {
                setEnding(false);
                setIssue(
                  "Sign out failed. Check your connection and try again.",
                );
              }
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
        {store.pending && <p>Finish syncing before signing out.</p>}
        {issue && (
          <p role="alert" className="failure">
            {issue}
          </p>
        )}
      </section>
      <GuestImport
        account={state}
        email={email}
        onSave={store.save}
        disabled={ending || phase !== "saved"}
      />
    </>
  );
}
