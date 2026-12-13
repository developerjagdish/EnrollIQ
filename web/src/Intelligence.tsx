import { useState, useRef, useEffect, FormEvent } from "react";
import {
  Sparkles,
  Send,
  Copy,
  ExternalLink,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import { useApp, Modal, Rec, api, match, date, count } from "./data";
import {
  Grid,
  Box,
  Filter,
  Options,
  Field,
  Person,
  Heading,
  SearchBox,
  Score,
  Panel,
} from "./ui";
import { unique } from "./Lists";
type Batch = {
  saved: number;
  cached: number;
  failed: number[];
  unknown: number;
};
export function Intelligence() {
  const { x, d, selected, select, refresh, open } = useApp();
  const [dep, department] = useState(""),
    [year, changeYear] = useState(""),
    [q, search] = useState(""),
    [target, course] = useState(0);
  const [limit, set] = useState(25),
    [force, toggle] = useState(false),
    [busy, wait] = useState(false),
    [progress, update] = useState(""),
    [error, err] = useState(""),
    [scope, filter] = useState(false);
  const stopped = useRef(false);
  useEffect(
    () => () => {
      stopped.current = true;
    },
    [],
  );
  const active = d.courses.filter(
    (c) => c.available && (!target || target === c.id),
  );
  const eligible = d.students.filter(
    (s) =>
      !x.enrolled.has(s.id) &&
      (!dep || s.department === dep) &&
      (!year || s.year === year) &&
      match(q, s.name, s.code, s.interests) &&
      active.some((c) => x.allowed(s, c)),
  );
  const ids = eligible.filter((s) => selected.includes(s.id)).map((s) => s.id);
  const results = x.ranked.filter(
    (r) => r.target === target && (!scope || ids.includes(r.student_id)),
  );
  function flip(id: number) {
    select(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  }
  async function run() {
    if (busy || !ids.length) return;
    wait(true);
    err("");
    stopped.current = false;
    let done = 0,
      cached = 0,
      saved = 0,
      unknown = 0;
    const failed: number[] = [];
    function report() {
      update(
        done +
          " / " +
          ids.length +
          " processed · " +
          saved +
          " saved (" +
          unknown +
          " unknown) · " +
          cached +
          " reused · " +
          failed.length +
          " skipped" +
          (failed.length
            ? " — " + failed.map((id) => x.student(id).code).join(", ")
            : ""),
      );
    }
    report();
    try {
      for (let i = 0; i < ids.length && !stopped.current; i += d.ai.batch) {
        const batch = ids.slice(i, i + d.ai.batch);
        const r = await api<Batch>("ai/analyze", {
          ids: batch,
          target,
          refresh: force,
        });
        cached += r.cached;
        saved += r.saved;
        unknown += r.unknown;
        failed.push(...r.failed);
        done += batch.length;
        report();
      }
    } catch (e) {
      err(
        (e as Error).message +
          " Earlier batches are retained. Retry with reuse enabled.",
      );
    } finally {
      try {
        await refresh();
      } catch {
        err("Refresh to see the latest saved results.");
      }
      wait(false);
      toggle(false);
      filter(true);
    }
  }
  return (
    <>
      <Heading
        title="AI Intelligence"
        desc="Find relevant certificate courses for students who have opted in."
      >
        <button onClick={() => open({ type: "insights" })}>
          Dashboard insights
        </button>
      </Heading>
      <Panel
        title="Opportunity finder"
        action={
          <span className="tag purple">
            <Sparkles />
            {d.ai.model}
          </span>
        }
      >
        {!d.ai.configured && (
          <div className="notice mb-4">
            AI generation is off. Configure a Mistral key and current token
            prices on the server.
          </div>
        )}
        <fieldset disabled={busy}>
          <div className="tools">
            <SearchBox value={q} set={search} hint="Name, ID or interest" />
            <Filter
              label="All departments"
              value={dep}
              set={department}
              list={unique(d.students.map((s) => s.department))}
            />
            <Filter
              label="All years"
              value={year}
              set={changeYear}
              list={unique(d.students.map((s) => s.year))}
            />
            <select
              aria-label="Target course"
              value={target}
              onChange={(e) => course(+e.target.value)}
            >
              <option value={0}>All open courses</option>
              {d.courses
                .filter((c) => c.available)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="tools my-4">
            <b>{count(eligible.length)} eligible</b>
            <select
              aria-label="Selection size"
              value={limit}
              onChange={(e) => set(+e.target.value)}
            >
              {[5, 10, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n} students
                </option>
              ))}
            </select>
            <button
              onClick={() => select(eligible.slice(0, limit).map((s) => s.id))}
            >
              Select first {limit}
            </button>
            <button className="link" onClick={() => select([])}>
              Clear
            </button>
          </div>
          <Grid
            size={5}
            rows={eligible}
            reset={[q, dep, year, target].join()}
            empty="No eligible students with an open course"
            cols={[
              [
                "",
                (s) => (
                  <input
                    type="checkbox"
                    aria-label={"Select " + s.code}
                    disabled={!ids.includes(s.id) && ids.length >= 50}
                    checked={ids.includes(s.id)}
                    onChange={() => flip(s.id)}
                  />
                ),
              ],
              ["Student", (s) => <Person s={s} />],
              ["Department", (s) => s.department || "—"],
              ["Interests", (s) => s.interests || "—"],
              ["Prior courses", (s) => s.previous || "—"],
            ]}
          />
        </fieldset>
        <div className="actions justify-between mt-4">
          <label className="check">
            <input
              type="checkbox"
              checked={force}
              disabled={busy}
              onChange={(e) => toggle(e.target.checked)}
            />
            Regenerate saved matches
          </label>
          {busy ? (
            <button
              onClick={() => {
                stopped.current = true;
              }}
            >
              <LoaderCircle className="animate-spin" />
              Stop after this batch
            </button>
          ) : (
            <button
              className="primary"
              disabled={!ids.length || !d.ai.configured}
              onClick={run}
            >
              <Sparkles />
              Analyze selection ({ids.length})
            </button>
          )}
        </div>
        <p className="mt-3">
          Only selected students matching current filters will be analyzed.
          Mistral receives course details, declared interests, prior courses and
          relevant enquiry stages. Review free text for personal details first.
        </p>
        {progress && (
          <div className="notice mt-3" role="status">
            {progress}
          </div>
        )}
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
      </Panel>
      <Panel
        cls="mt-5"
        title="Saved priorities"
        action={
          <label className="check">
            <input
              type="checkbox"
              checked={scope}
              onChange={(e) => filter(e.target.checked)}
            />
            Selection only
          </label>
        }
      >
        <p className="mb-4">
          Saved for the course filter above. Scores guide follow-up and do not
          predict acceptance or enrollment probability.
        </p>
        <Grid
          rows={results}
          reset={String(target) + scope}
          cols={[
            ["Student", (r) => <Person s={x.student(r.student_id)} />],
            [
              "Recommendation",
              (r) =>
                r.course ? x.course(r.course).name : "Insufficient evidence",
            ],
            ["Priority", (r) => <Score v={r.score} />, (r) => r.score ?? -1],
            ["Saved", (r) => date(r.created)],
            [
              "",
              (r) => (
                <button
                  onClick={() => open({ type: "recommendation", item: r })}
                >
                  Review
                  <ArrowRight />
                </button>
              ),
            ],
          ]}
        />
      </Panel>
    </>
  );
}
function Detail({ r }: { r: Rec }) {
  const { x, open } = useApp();
  const s = x.student(r.student_id),
    c = r.course ? x.course(r.course) : null;
  return (
    <Box title="Review suggestion">
      <Person s={s} />
      <div className="notice my-4">
        <Score v={r.score} />
        <h3 className="mt-3">{c?.name || "Insufficient evidence"}</h3>
        {r.alternative && <p>Alternative · {x.course(r.alternative).name}</p>}
      </div>
      <h3>Evidence</h3>
      <p className="my-3">{r.reason}</p>
      <h3>Suggested approach</h3>
      <p className="my-3">{r.strategy}</p>
      {c && x.allowed(s, c) && (
        <div className="actions">
          <button
            onClick={() =>
              open({ type: "enquiry", student_id: s.id, course_id: c.id })
            }
          >
            Add follow-up
          </button>
          <button
            className="primary"
            onClick={() =>
              open({ type: "draft", student_id: s.id, course_id: c.id })
            }
          >
            <Sparkles />
            Draft message
          </button>
        </div>
      )}
    </Box>
  );
}
function Assistant({ m }: { m: Modal }) {
  const { x, d, refresh, notify } = useApp();
  const draft = m.type === "draft" ? m : null;
  const chat = m.type === "assistant";
  const [kind, type] = useState(
      draft?.reminder ? "Payment reminder" : "WhatsApp",
    ),
    [tone, set] = useState("Professional"),
    [input, write] = useState(""),
    [result, edit] = useState("");
  const [history, add] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  const s = draft ? x.student(draft.student_id) : null;
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    err("");
    try {
      const path = draft ? "draft" : chat ? "ask" : "insights";
      const body = draft
        ? {
            student_id: draft.student_id,
            course_id: draft.course_id,
            kind,
            tone,
          }
        : chat
          ? {
              question: input,
              history: history.slice(-4).map((t) => t.slice(0, 600)),
            }
          : {};
      const response = await api<{ text: string }>("ai/" + path, body);
      if (chat) {
        add([...history, input, response.text]);
        write("");
      } else edit(response.text);
    } catch (ex) {
      err((ex as Error).message);
    } finally {
      try {
        await refresh();
      } catch {
        notify("Refresh to update estimated usage");
      }
      wait(false);
    }
  }
  const valid = !!s?.phone && /^[1-9]\d{7,14}$/.test(s.phone);
  return (
    <Box
      title={
        draft ? "Message studio" : chat ? "Ask EnrollIQ" : "Dashboard insights"
      }
    >
      <p className="mb-4">
        {draft
          ? s?.name + " · " + x.course(draft.course_id).name
          : "Uses aggregate totals and the latest 60 courses. Keep personal information out of questions."}
      </p>
      <form onSubmit={send} className="space-y-4">
        {draft && (
          <div className="twocol">
            <Field label="Format">
              <select
                value={kind}
                onChange={(e) => {
                  type(e.target.value);
                  edit("");
                }}
              >
                <Options
                  list={
                    draft.reminder
                      ? ["Payment reminder"]
                      : ["WhatsApp", "Email", "Phone script", "Follow-up"]
                  }
                />
              </select>
            </Field>
            <Field label="Tone">
              <select value={tone} onChange={(e) => set(e.target.value)}>
                <Options
                  list={[
                    "Professional",
                    "Friendly",
                    "Formal",
                    "Short and direct",
                  ]}
                />
              </select>
            </Field>
          </div>
        )}
        {chat && (
          <>
            {history.map((t, i) => (
              <div className={"answer " + (i % 2 ? "" : "tint")} key={i}>
                {t}
              </div>
            ))}
            <textarea
              placeholder="Which courses have the most seats available?"
              aria-label="Question"
              maxLength={600}
              required
              value={input}
              onChange={(e) => write(e.target.value)}
            />
          </>
        )}
        {result &&
          (draft ? (
            <textarea
              rows={8}
              aria-label="Editable draft"
              value={result}
              onChange={(e) => edit(e.target.value)}
            />
          ) : (
            <div className="answer">{result}</div>
          ))}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {!d.ai.configured && (
          <div className="notice">
            Mistral credentials or prices missing. See Settings.
          </div>
        )}
        <div className="actions">
          <button className="primary" disabled={busy || !d.ai.configured}>
            {busy ? (
              <LoaderCircle className="animate-spin" />
            ) : chat ? (
              <Send />
            ) : (
              <Sparkles />
            )}
            {chat ? "Ask" : result ? "Regenerate" : "Generate"}
          </button>
          {draft && result && s?.consent && (
            <>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard
                    .writeText(result)
                    .then(() => notify("Copied"))
                    .catch(() => notify("Select text and copy manually"))
                }
              >
                <Copy />
                Copy
              </button>
              {valid && (
                <a
                  className="btn"
                  rel="noreferrer"
                  target="_blank"
                  href={
                    "https://wa.me/" +
                    s.phone +
                    "?text=" +
                    encodeURIComponent(result)
                  }
                >
                  WhatsApp
                  <ExternalLink />
                </a>
              )}
            </>
          )}
        </div>
        <p>
          Review generated text before use.{" "}
          {draft && !valid
            ? "A full phone number with country code is needed for WhatsApp."
            : ""}
        </p>
      </form>
    </Box>
  );
}
export function AIBox({ m }: { m: Modal }) {
  return m.type === "recommendation" ? (
    <Detail r={m.item} />
  ) : (
    <Assistant m={m} />
  );
}
