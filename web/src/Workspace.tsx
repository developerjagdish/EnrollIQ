import { useState, useEffect } from "react";
import {
  UserPlus,
  ShieldCheck,
  UsersRound,
  KeyRound,
  LogOut,
  CalendarDays,
  Plus,
  Download,
  Clock3,
  Pencil,
  Printer,
} from "lucide-react";
import {
  api,
  useApp,
  useCan,
  date,
  match,
  download,
  Member,
  WorkModal,
  Task,
} from "./data";
import {
  Heading,
  Box,
  Panel,
  Form,
  Field,
  Input,
  Options,
  Tag,
  SearchBox,
  Filter,
  Grid,
} from "./ui";
import { unique } from "./Lists";
import { summarize } from "./report";

const rights = {
  Lead: "All records, team access, activity history and college settings.",
  Manager:
    "Assign work, manage courses, register students and record fees. No account management or deletion.",
  Admissions:
    "Manage students and enquiries, use AI and register at the listed fee. Can view balances but cannot record payments.",
  Finance:
    "Review registered students and collect fees. No outreach data, AI access or enrollment edits.",
};
const roles = ["Manager", "Admissions", "Finance"];
const stages = ["To do", "In progress", "Done"];
const stamp = (v?: string) =>
  v
    ? new Date(v).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Never";
function summary(m: Member) {
  return !m.active
    ? "Suspended"
    : m.setup_expired
      ? "Setup expired"
      : m.must_change
        ? "Setup pending"
        : m.signed_in
          ? "Signed in"
          : "Active";
}

export function Team() {
  const { d, open } = useApp(),
    [q, search] = useState(""),
    [role, choose] = useState("");
  const filtered = d.team.filter(
    (m) => match(q, m.name, m.email) && (!role || m.role === role),
  );
  return (
    <>
      <Heading
        title="Team"
        desc={d.profile.college + " · Staff access and responsibilities"}
      >
        <button className="primary" onClick={() => open({ type: "member" })}>
          <UserPlus />
          Add member
        </button>
      </Heading>
      <div className="totals">
        {(
          [
            [UsersRound, "Accounts", d.team.length],
            [
              ShieldCheck,
              "Signed in",
              d.team.filter((m) => m.signed_in).length,
            ],
            [
              KeyRound,
              "Setup pending",
              d.team.filter((m) => m.must_change && m.active).length,
            ],
            [Clock3, "Suspended", d.team.filter((m) => !m.active).length],
          ] as const
        ).map(([Icon, label, n]) => (
          <div key={label}>
            <Icon />
            <span>{label}</span>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="panel listpanel">
        <div className="tools">
          <SearchBox hint="Search name or email" value={q} set={search} />
          <Filter
            label="All roles"
            list={Object.keys(rights)}
            value={role}
            set={choose}
          />
        </div>
        <Grid<Member>
          rows={filtered}
          reset={q + role}
          cols={[
            [
              "Staff member",
              (m) => (
                <div className="staffname">
                  <span className="avatar">{m.name[0]}</span>
                  <div>
                    <b>{m.name}</b>
                    <small>{m.email}</small>
                  </div>
                </div>
              ),
              (m) => m.name,
            ],
            [
              "Role",
              (m) => <span className="tag purple">{m.role}</span>,
              (m) => m.role,
            ],
            [
              "Access",
              (m) => (
                <>
                  <Tag value={summary(m)} />
                  {!!m.id && <small>Last login · {stamp(m.last_login)}</small>}
                </>
              ),
            ],
            [
              "Open tasks",
              (m) =>
                d.tasks.filter(
                  (t) => t.assignee === m.id && t.status !== "Done",
                ).length,
            ],
            [
              "Actions",
              (m) =>
                m.id === 0 ? (
                  <b>You</b>
                ) : (
                  <div className="actions">
                    <button onClick={() => open({ type: "member", item: m })}>
                      <Pencil />
                      Manage
                    </button>
                    <button
                      aria-label={"Reset password for " + m.name}
                      title="Reset password"
                      className="icon"
                      onClick={() => open({ type: "reset", item: m })}
                    >
                      <KeyRound />
                    </button>
                    {m.active && (
                      <button
                        title="End session"
                        className="icon"
                        aria-label={"Sign out " + m.name}
                        onClick={() => open({ type: "revoke", item: m })}
                      >
                        <LogOut />
                      </button>
                    )}
                  </div>
                ),
            ],
          ]}
        />
      </div>
      <Panel title="Role permissions" cls="mt-6">
        {Object.entries(rights).map(([name, description]) => (
          <div className="roleline" key={name}>
            <b>{name}</b>
            <p>{description}</p>
          </div>
        ))}
      </Panel>
    </>
  );
}

function taskLabel(t: Task, today: string) {
  return t.status === "Done"
    ? "Completed"
    : t.due < today
      ? "Overdue"
      : t.due === today
        ? "Today"
        : "";
}
export function Tasks() {
  const { d, open } = useApp(),
    assign = useCan()("assign");
  const [owner, pick] = useState(
      useApp().initialFilter === "Mine" ? String(d.me.id) : "",
    ),
    [q, search] = useState(""),
    [late, filter] = useState(useApp().initialFilter === "Overdue");
  const rows = d.tasks.filter(
    (t) =>
      (owner === "" || String(t.assignee) === owner) &&
      match(q, t.title, t.notes) &&
      (!late || taskLabel(t, d.today) === "Overdue"),
  );
  const names = new Map(
    d.team.map((m) => [m.id, m.name + (m.active ? "" : " (suspended)")]),
  );
  return (
    <>
      <Heading
        title="Tasks"
        desc={
          assign
            ? "Assign work and track deadlines across the team."
            : "Review your assignments and update progress."
        }
      >
        {assign && (
          <button className="primary" onClick={() => open({ type: "task" })}>
            <Plus />
            New task
          </button>
        )}
      </Heading>
      <div className="tools mb-5">
        <SearchBox value={q} set={search} hint="Search tasks" />
        {assign && (
          <select
            value={owner}
            aria-label="Assignee filter"
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Whole team</option>
            {d.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === d.me.id ? "My tasks" : names.get(m.id)}
              </option>
            ))}
          </select>
        )}
        <button
          aria-pressed={late}
          className={late ? "danger" : ""}
          onClick={() => filter(!late)}
        >
          <Clock3 />
          Overdue only
        </button>
      </div>
      <div className="lanes">
        {stages.map((stage, i) => {
          const lane = rows.filter((t) => t.status === stage);
          return (
            <section key={stage}>
              <h3>
                {stage} <span>{lane.length}</span>
              </h3>
              {lane.map((t) => (
                <button
                  key={t.id}
                  className="ticket"
                  onClick={() => open({ type: "task", item: t })}
                >
                  <span className="tickethead">
                    <Tag value={t.priority} priority />
                    <small>#{t.id}</small>
                  </span>
                  <b>{t.title}</b>
                  <span>{names.get(t.assignee)}</span>
                  <small
                    className={taskLabel(t, d.today) === "Overdue" ? "red" : ""}
                  >
                    <CalendarDays />
                    {date(t.due)} {taskLabel(t, d.today)}
                  </small>
                </button>
              ))}
              {!lane.length && (
                <p>
                  {late || q
                    ? "No matching tasks"
                    : i === 0 && assign
                      ? "Add a task to get started."
                      : "No tasks here"}
                </p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

export function WorkDialog({ m }: { m: WorkModal }) {
  const { d, open, refresh, notify } = useApp(),
    assign = useCan()("assign");
  const [role, set] = useState(
    m.type === "member" ? m.item?.role || "Admissions" : "Admissions",
  );
  async function save(path: string, body: unknown, method = "POST") {
    await api(path, body, method);
    open(null);
    try {
      await refresh();
      notify("Changes saved");
    } catch {
      notify("Saved. Refresh to update this page.");
    }
  }
  const password = (
    <Input
      full
      name="password"
      type="password"
      autoComplete="new-password"
      required
      minLength={12}
      maxLength={256}
      label="Temporary password · 12+ characters"
    />
  );
  const warning = (
    <p className="full">
      Share the temporary password privately. It expires in 24 hours and must be
      changed before opening the workspace.
    </p>
  );
  if (m.type === "member") {
    const member = m.item;
    return (
      <Box title={member ? "Manage member" : "Add member"}>
        <Form
          label={member ? "Save member" : "Create account"}
          submit={(f) =>
            save(
              member ? "team/" + member.id : "team",
              {
                ...Object.fromEntries(f),
                ...(member
                  ? {
                      revision: member.revision,
                      active: f.get("active") === "yes",
                    }
                  : {}),
              },
              member ? "PUT" : "POST",
            )
          }
        >
          <Input
            full
            name="name"
            label="Full name"
            defaultValue={member?.name}
            required
            maxLength={120}
          />
          <Input
            full
            name="email"
            label="Staff email"
            autoComplete="off"
            type="email"
            defaultValue={member?.email}
            required
          />
          <Field full label="Role">
            <select
              name="role"
              value={role}
              onChange={(e) => set(e.target.value as Member["role"])}
            >
              <Options list={roles} />
            </select>
          </Field>
          <p className="notice full">{rights[role]}</p>
          {member ? (
            <>
              <Field full label="Access">
                <select
                  name="active"
                  defaultValue={member.active ? "yes" : "no"}
                >
                  <option value="yes">Active</option>
                  <option value="no">Suspended</option>
                </select>
              </Field>
              <p className="full">
                Saving signs this person out. Suspending access preserves their
                tasks and history.
              </p>
            </>
          ) : (
            <>
              {password}
              {warning}
            </>
          )}
        </Form>
      </Box>
    );
  }
  if (m.type === "task") {
    const t = m.item;
    return (
      <Box title={t ? "Task #" + t.id : "New task"}>
        <Form
          label={t ? "Save task" : "Create task"}
          submit={(f) => {
            const data = Object.fromEntries(f);
            if (!assign && t)
              return save(
                "tasks/" + t.id + "/progress",
                { status: data.status, revision: t.revision },
                "PUT",
              );
            if (data.assignee === undefined)
              throw new Error("Choose an active assignee");
            return save(
              t ? "tasks/" + t.id : "tasks",
              {
                ...data,
                assignee: Number(data.assignee),
                revision: t?.revision,
              },
              t ? "PUT" : "POST",
            );
          }}
        >
          {assign ? (
            <>
              <Input
                full
                label="Task title"
                name="title"
                maxLength={120}
                defaultValue={t?.title}
                required
              />
              <Field full label="Assign to">
                <select
                  name="assignee"
                  defaultValue={t?.assignee ?? d.me.id}
                  required
                >
                  {d.team
                    .filter((m) => m.active || m.id === t?.assignee)
                    .map((m) => (
                      <option key={m.id} value={m.id} disabled={!m.active}>
                        {m.name} · {m.role}
                        {m.active ? "" : " (suspended)"}
                      </option>
                    ))}
                </select>
              </Field>
              <Input
                name="due"
                type="date"
                label="Due date"
                required
                defaultValue={t?.due || d.today}
              />
              <Field label="Priority">
                <select name="priority" defaultValue={t?.priority}>
                  <Options list={["Normal", "High", "Urgent"]} />
                </select>
              </Field>
              <Field full label="Instructions">
                <textarea
                  rows={3}
                  name="notes"
                  maxLength={1500}
                  defaultValue={t?.notes}
                  placeholder="Keep private student details in the student record."
                />
              </Field>
            </>
          ) : (
            t && (
              <div className="full">
                <h3>{t.title}</h3>
                <p className="my-3 whitespace-pre-wrap">{t.notes}</p>
                <b>
                  {t.priority} · Due {date(t.due)}
                </b>
              </div>
            )
          )}
          <Field full label="Progress">
            <select name="status" defaultValue={t?.status}>
              <Options list={stages} />
            </select>
          </Field>
        </Form>
      </Box>
    );
  }
  const reset = m.type === "reset";
  return (
    <Box title={reset ? "Reset password" : "End session"}>
      <Form
        danger
        label={reset ? "Reset password" : "Sign out member"}
        submit={(f) =>
          save(
            "team/" + m.item.id + "/" + m.type,
            reset
              ? { password: f.get("password"), revision: m.item.revision }
              : {},
          )
        }
      >
        <p className="full">This signs {m.item.name} out immediately.</p>
        {reset && (
          <>
            {password}
            {warning}
          </>
        )}
      </Form>
    </Box>
  );
}

type EventRow = {
  id: number;
  actor: string;
  role: string;
  action: string;
  resource: string;
  reference: string;
  created: string;
};
export function Activity() {
  const { d } = useApp(),
    [actor, set] = useState(""),
    [resource, select] = useState("");
  const [entries, write] = useState<EventRow[]>([]),
    [busy, wait] = useState(false),
    [error, err] = useState(""),
    [more, show] = useState(false);
  const [cursor, move] = useState(0);
  useEffect(() => {
    let ignore = false;
    wait(true);
    err("");
    const qs = new URLSearchParams();
    if (actor) qs.set("actor", actor);
    if (resource) qs.set("resource", resource);
    if (cursor) qs.set("before", String(cursor));
    api<{ events: EventRow[]; more: boolean }>("activity?" + qs)
      .then((out) => {
        if (!ignore) {
          write((old) => (cursor ? [...old, ...out.events] : out.events));
          show(out.more);
        }
      })
      .catch((e) => {
        if (!ignore) err(e.message);
      })
      .finally(() => {
        if (!ignore) wait(false);
      });
    return () => {
      ignore = true;
    };
  }, [actor, resource, cursor, cursor ? null : d.students]);
  return (
    <>
      <Heading
        title="Activity"
        desc="Account access and recorded changes, newest first."
      />
      <div className="panel listpanel">
        <div className="tools">
          <select
            aria-label="Filter by staff"
            value={actor}
            onChange={(e) => {
              set(e.target.value);
              move(0);
            }}
          >
            <option value="">All staff</option>
            {d.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <Filter
            label="All areas"
            value={resource}
            set={(v) => {
              select(v);
              move(0);
            }}
            list={[
              "Account",
              "Session",
              "Task",
              "Student",
              "Roster",
              "Enquiry",
              "Course",
              "Enrollment",
              "Payment",
              "AI",
              "Settings",
            ]}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <div className="activityfeed">
          {entries.map((e) => (
            <div key={e.id}>
              <span className="avatar">{e.actor[0]}</span>
              <div>
                <b>{e.actor}</b>
                <small>{e.role}</small>
              </div>
              <div>
                {e.action}
                <small>
                  {e.resource}{" "}
                  {e.reference && (/^\d+$/.test(e.reference) ? "#" : "")}
                  {e.reference}
                </small>
              </div>
              <time>{stamp(e.created)}</time>
            </div>
          ))}
          {busy ? (
            <p>Loading activity…</p>
          ) : !entries.length && !error ? (
            <p>No events match these filters.</p>
          ) : (
            more && (
              <button onClick={() => move(entries.at(-1)!.id)}>
                Load older events
              </button>
            )
          )}
        </div>
      </div>
    </>
  );
}

export function Reports() {
  const { d, x } = useApp();
  const [from, start] = useState(""),
    [until, end] = useState(""),
    [dept, pick] = useState(""),
    [course, choose] = useState("");
  const invalid = !!(from && until && until < from);
  const r = summarize(d, { from, until, dept, course });
  const header = [
    "Course",
    "Registrations",
    "Net fees",
    "Received",
    "Due",
    "Currency",
  ];
  const output = () =>
    download("enrollment-report-" + d.today, [
      header,
      ...r.groups.map((g) => [
        g.name,
        g.registrations,
        g.net / 100,
        g.paid / 100,
        (g.net - g.paid) / 100,
        d.profile.currency,
      ]),
    ]);
  return (
    <div className="college-report">
      <Heading title="Reports" desc="Enrollment and fee statement">
        <button
          onClick={() => window.print()}
          disabled={invalid || !r.groups.length}
        >
          <Printer />
          Print
        </button>
        <button
          className="primary"
          onClick={output}
          disabled={invalid || !r.groups.length}
        >
          <Download />
          Export CSV
        </button>
      </Heading>
      <div className="reportfilters">
        <Input
          type="date"
          label="Joined from"
          value={from}
          onChange={(e) => start(e.target.value)}
        />
        <Input
          type="date"
          label="Joined through"
          value={until}
          onChange={(e) => end(e.target.value)}
        />
        <Filter
          label="All departments"
          value={dept}
          set={pick}
          list={unique(d.students.map((s) => s.department))}
        />
        <Filter
          label="All courses"
          value={course}
          set={choose}
          list={d.courses.map((c) => c.name)}
        />
        <button
          onClick={() => {
            start("");
            end("");
            pick("");
            choose("");
          }}
        >
          Clear
        </button>
      </div>
      {invalid ? (
        <p className="error">
          The end date must be on or after the start date.
        </p>
      ) : (
        <>
          <Panel
            title={d.profile.college}
            action={<span className="tag purple">{d.profile.year}</span>}
          >
            <p>
              {dept || "All departments"} · {course || "All courses"} ·{" "}
              {from ? date(from) : "First enrollment"} to{" "}
              {date(until || d.today)}
            </p>
            <div className="reportnums">
              {[
                ["Students", r.students],
                ["Net fees", x.money(r.net)],
                ["Received", x.money(r.paid)],
                ["Outstanding", x.money(r.net - r.paid)],
              ].map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <div className="reporttable">
              <table>
                <thead>
                  <tr>
                    {header.slice(0, 5).map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.groups.map((g) => (
                    <tr key={g.name}>
                      <td>{g.name}</td>
                      <td>{g.registrations}</td>
                      <td>{x.money(g.net)}</td>
                      <td>{x.money(g.paid)}</td>
                      <td>{x.money(g.net - g.paid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!r.groups.length && (
              <p className="empty">No enrollments match these filters.</p>
            )}
            <p className="mt-5">
              Includes all payments through {date(d.today)} for the selected
              registrations. Excludes cancellations. Each student counts once.
            </p>
          </Panel>
        </>
      )}
    </div>
  );
}
