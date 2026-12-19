import React, { useState } from "react";
import { Import } from "lucide-react";
import { previewGuest } from "./guestMerge";
import type { State } from "./model";

type Props = {
  account: State;
  email: string;
  onSave: (data: State) => void;
  disabled: boolean;
};
type Preview = NonNullable<Awaited<ReturnType<typeof previewGuest>>>;

export default function GuestImport({
  account,
  email,
  onSave,
  disabled,
}: Props) {
  const [review, setReview] = useState<{
    result: Preview;
    before: State;
    email: string;
    raw: string;
    fromFile: boolean;
  }>();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  async function read(file?: File) {
    setLoading(true);
    setMessage("");
    try {
      if (file && file.size > 5000000) throw new Error();
      const raw = file ? await file.text() : localStorage.getItem("earn");
      if (!raw)
        return setMessage("No guest data found on this site in this browser.");
      const result = await previewGuest(account, raw);
      if (!result) return setMessage("This copy has already been imported.");
      setReview({ result, before: account, email, raw, fromFile: !!file });
    } catch {
      setMessage("Couldn’t read this guest copy. All data is unchanged.");
    } finally {
      setLoading(false);
    }
  }
  function apply() {
    if (disabled || !review) return;
    try {
      if (
        review.email !== email ||
        review.before !== account ||
        (!review.fromFile && localStorage.getItem("earn") !== review.raw)
      ) {
        setMessage(
          "The data changed. Review the latest copy before importing.",
        );
        return;
      }
      onSave(review.result.merged);
      setMessage(
        "Import added. Check the account sync status before switching devices.",
      );
    } catch {
      setMessage("Couldn’t import. Your guest copy is still on this device.");
    } finally {
      setReview(undefined);
    }
  }
  const preview = review?.email === email ? review.result : undefined;
  return (
    <section className="panel">
      <h2>
        <Import />
        Bring in guest data
      </h2>
      <p>
        Import your own guest plans from this browser on this site. Repeat on
        each device you used as a guest. The local copy stays on that device.
      </p>
      <div aria-live="polite">
        {message && <p>{message}</p>}
        {preview && (
          <>
            <p>
              For <b>{email}</b> · {preview.days.length} days, {preview.tasks}{" "}
              missions, {preview.perks} privileges, {preview.templates}{" "}
              templates.
            </p>
            {review && (preview.days.length > 0 || preview.templates > 0) && (
              <details className="extra">
                <summary>View entries to import</summary>
                <div className="max-h-48 overflow-y-auto">
                  {preview.days.map((day) => {
                    const p = preview.merged.days[day],
                      before = review.before.days[day];
                    const additions = [
                      ...p.tasks.slice(before?.tasks.length ?? 0),
                      ...p.perks.slice(before?.perks.length ?? 0),
                    ];
                    return (
                      <p key={day}>
                        {day} ·{" "}
                        {additions.map((item) => item.name).join(" · ") ||
                          "Plan history"}
                      </p>
                    );
                  })}
                  {preview.templates > 0 && (
                    <p>
                      Templates ·{" "}
                      {preview.merged.templates
                        .slice(-preview.templates)
                        .map((t) => t.name)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              </details>
            )}
            <p>
              Your account profile and existing entries take priority. Matching
              mission names on the same day and matching template names count as
              duplicates.
            </p>
            {preview.examples > 0 && (
              <p>Excluded {preview.examples} unchanged example missions.</p>
            )}
            {preview.skipped > 0 && (
              <p>
                Skipped {preview.skipped} overlapping entries, including linked
                privileges.
              </p>
            )}
            {preview.protectedDays > 0 && (
              <p>
                Skipped {preview.protectedDays} overlapping days to protect
                strict plans or legacy reward rules.
              </p>
            )}
            {!preview.days.length && !preview.templates && (
              <p>No new entries to import.</p>
            )}
          </>
        )}
      </div>
      {preview ? (
        <div className="flex flex-wrap gap-4">
          {(preview.days.length > 0 || preview.templates > 0) && (
            <button
              className="primary"
              type="button"
              disabled={disabled}
              onClick={apply}
            >
              Confirm import
            </button>
          )}
          <button type="button" onClick={() => setReview(undefined)}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={disabled || loading}
            onClick={() => read()}
          >
            {loading ? "Reviewing…" : "Review guest data"}
          </button>
          <details className="extra mt-5">
            <summary>Import a backup</summary>
            <label>
              Review your EARN IT backup from a different site or browser.
              <input
                type="file"
                disabled={loading || disabled}
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void read(file);
                }}
              />
            </label>
          </details>
        </>
      )}
    </section>
  );
}
