import { useState } from "react";
import {
  Plus,
  Download,
  Upload,
  Trash2,
  Pencil,
  Sparkles,
  ArrowUpRight,
  BookOpen,
} from "lucide-react";
import { Grid, Filter, Heading, SearchBox, Person, Tag, Panel } from "./ui";
import {
  useApp,
  useCan,
  Student,
  Course,
  Enrollment,
  Enquiry,
  match,
  date,
  count,
  download,
  stages,
} from "./data";
export const headers = [
  "code",
  "name",
  "email",
  "phone",
  "department",
  "year",
  "semester",
  "interests",
  "previous",
  "consent",
  "notes",
] as const;
export const unique = (values: string[]) =>
  Array.from(new Set(values.filter(Boolean))).sort();
export function Students() {
  const can = useCan();
  const { d, x, open, selected, select, go, notify } = useApp();
  const [q, search] = useState(""),
    [dep, dept] = useState(""),
    [year, set] = useState(""),
    [tab, pick] = useState(
      useApp().initialFilter === "Non-enrolled"
        ? "Non-enrolled"
        : "All students",
    );
  const suggested = new Set(
    x.ranked.filter((r) => r.course).map((r) => r.student_id),
  );
  const filtered = d.students.filter(
    (s) =>
      match(q, s.name, s.email, s.phone, s.code) &&
      (!dep || dep === s.department) &&
      (!year || s.year === year) &&
      (tab === "All students" ||
        (tab === "Enrolled"
          ? x.enrolled.has(s.id)
          : tab === "Non-enrolled"
            ? !x.enrolled.has(s.id)
            : suggested.has(s.id))),
  );
  function toggle(id: number) {
    if (selected.includes(id)) select(selected.filter((v) => v !== id));
    else if (selected.length < 50) select([...selected, id]);
    else notify("Select at most 50 students");
  }
  function analyze() {
    const valid = d.students.filter(
      (s) => selected.includes(s.id) && s.consent && !x.enrolled.has(s.id),
    );
    if (!valid.length) {
      notify("Choose non-enrolled students with contact permission");
      return;
    }
    select(valid.map((s) => s.id));
    go("AI Intelligence");
  }
  return (
    <>
      <Heading
        title="Students"
        desc={count(d.students.length) + " students in the college roster"}
      >
        <button onClick={() => open({ type: "import" })}>
          <Upload />
          Import
        </button>
        <button
          onClick={() =>
            download("students", [
              Array.from(headers),
              ...filtered.map((s) => headers.map((h) => s[h])),
            ])
          }
        >
          <Download />
          Export
        </button>
        <button className="primary" onClick={() => open({ type: "student" })}>
          <Plus />
          Add student
        </button>
      </Heading>
      <div className="panel listpanel">
        <div className="tabs">
          {["All students", "Enrolled", "Non-enrolled", "AI recommended"].map(
            (v) => (
              <button
                key={v}
                className={tab === v ? "current" : ""}
                onClick={() => pick(v)}
              >
                {v}
              </button>
            ),
          )}
        </div>
        <div className="tools">
          <SearchBox
            value={q}
            set={search}
            hint="Search name, ID, email or phone"
          />
          <Filter
            label="All departments"
            value={dep}
            set={dept}
            list={unique(d.students.map((s) => s.department))}
          />
          <Filter
            label="All years"
            value={year}
            set={set}
            list={unique(d.students.map((s) => s.year))}
          />
        </div>
        {!!selected.length && (
          <div className="tools tint">
            {selected.length} selected{" "}
            <button onClick={() => select([])}>Clear</button>
            <button onClick={analyze}>
              <Sparkles />
              Review eligible students
            </button>
          </div>
        )}
        <Grid<Student>
          rows={filtered}
          reset={[q, dep, year, tab].join()}
          cols={[
            [
              "",
              (s) => (
                <input
                  type="checkbox"
                  aria-label={"Select " + s.code}
                  checked={selected.includes(s.id)}
                  onChange={() => toggle(s.id)}
                />
              ),
            ],
            ["Student", (s) => <Person s={s} />, (s) => s.name],
            [
              "Department",
              (s) => (
                <>
                  {s.department || "—"}
                  <small>{s.year && "Year " + s.year}</small>
                </>
              ),
              (s) => s.department,
            ],
            [
              "Contact",
              (s) => (
                <>
                  {s.email || "—"}
                  <small>{s.phone}</small>
                </>
              ),
            ],
            ["Permission", (s) => (s.consent ? "Granted" : "Off")],
            [
              "Status",
              (s) => (
                <Tag
                  value={x.enrolled.has(s.id) ? "Enrolled" : "Non-enrolled"}
                />
              ),
            ],
            [
              "Actions",
              (s) => (
                <div className="actions">
                  <button
                    className="icon"
                    aria-label="Edit student"
                    onClick={() => open({ type: "student", item: s })}
                  >
                    <Pencil />
                  </button>
                  {can("delete") && (
                    <button
                      className="icon"
                      aria-label="Delete student"
                      onClick={() =>
                        open({
                          type: "delete",
                          resource: "students",
                          id: s.id,
                          name: s.name,
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              ),
            ],
          ]}
        />
      </div>
    </>
  );
}
export function Courses() {
  const can = useCan();
  const { d, x, open } = useApp();
  const [q, search] = useState(""),
    [status, set] = useState("");
  const rows = d.courses.filter(
    (c) =>
      match(q, c.name, c.category, c.instructor) &&
      (!status || c.status === status),
  );
  return (
    <>
      <Heading
        title="Courses"
        desc="Manage fees, seat limits and registration windows."
      >
        {can("catalog") && (
          <button className="primary" onClick={() => open({ type: "course" })}>
            <Plus />
            Add course
          </button>
        )}
      </Heading>
      <div className="tools mb-5">
        <SearchBox value={q} set={search} hint="Search the catalog" />
        <Filter
          label="All statuses"
          list={["Active", "Upcoming", "Closed"]}
          value={status}
          set={set}
        />
      </div>
      <div className="catalog">
        {rows.map((c) => (
          <Panel key={c.id} title={c.name} action={<Tag value={c.status} />}>
            <p className="flex gap-2 items-center">
              <BookOpen />
              {[c.category, c.duration].filter(Boolean).join(" · ") ||
                "Certificate"}
            </p>
            <div className="seat">
              <b>{x.money(c.fee)}</b>
              <span>
                {x.seats(c.id)} / {c.capacity} seats
              </span>
            </div>
            <progress max={c.capacity} value={x.seats(c.id)} />
            <p>
              {c.available ? "Registration open" : "Unavailable"} ·{" "}
              {c.deadline ? "Deadline " + date(c.deadline) : "No deadline"}
            </p>
            <div className="actions mt-5">
              <button
                className="link mr-auto"
                onClick={() => open({ type: "courseDetails", item: c })}
              >
                View course
                <ArrowUpRight />
              </button>
              {can("catalog") && (
                <button
                  aria-label="Edit course"
                  className="icon"
                  onClick={() => open({ type: "course", item: c })}
                >
                  <Pencil />
                </button>
              )}
              {can("delete") && (
                <button
                  className="icon"
                  aria-label="Delete course"
                  onClick={() =>
                    open({
                      type: "delete",
                      resource: "courses",
                      id: c.id,
                      name: c.name,
                    })
                  }
                >
                  <Trash2 />
                </button>
              )}
            </div>
          </Panel>
        ))}
      </div>
      {!rows.length && <p className="empty">No courses to show</p>}
    </>
  );
}
export function EnrollmentTable({
  rows,
  reset,
}: {
  rows: Enrollment[];
  reset?: string;
}) {
  const { x, open } = useApp();
  const can = useCan();
  return (
    <Grid<Enrollment>
      rows={rows}
      reset={reset}
      cols={[
        [
          "Student",
          (e) => <Person s={x.student(e.student_id)} />,
          (e) => x.student(e.student_id).name,
        ],
        [
          "Course",
          (e) => (
            <>
              {x.course(e.course_id).name}
              <small>
                {date(e.date_joined)} · {e.status}
              </small>
            </>
          ),
          (e) => x.course(e.course_id).name,
        ],
        [
          "Net fee",
          (e) => x.money(e.fee - e.discount),
          (e) => e.fee - e.discount,
        ],
        ["Paid", (e) => x.money(x.paid(e)), x.paid],
        ["Due", (e) => x.money(x.due(e)), x.due],
        ["Payment", (e) => <Tag value={x.status(e)} />],
        [
          "Actions",
          (e) => (
            <div className="actions">
              <button onClick={() => open({ type: "registration", item: e })}>
                Details
              </button>
              {can("finance") && x.due(e) > 0 && (
                <button
                  className="link"
                  onClick={() => open({ type: "payment", item: e })}
                >
                  Pay
                </button>
              )}
            </div>
          ),
        ],
      ]}
    />
  );
}
export function Enrollments() {
  const can = useCan();
  const { d, x, open } = useApp();
  const [q, search] = useState(""),
    [payment, set] = useState(useApp().initialFilter),
    [course, filter] = useState("");
  const rows = d.enrollments.filter(
    (e) =>
      match(
        q,
        x.student(e.student_id).name,
        x.student(e.student_id).code,
        e.status,
      ) &&
      (!payment ||
        (payment === "Outstanding" ? x.due(e) > 0 : x.status(e) === payment)) &&
      (!course || course === x.course(e.course_id).name),
  );
  function exportRows() {
    download("enrollments", [
      [
        "Student ID",
        "Name",
        "Course",
        "Date",
        "Fee",
        "Discount",
        "Paid",
        "Due",
        "Payment",
        "Status",
        "Currency",
      ],
      ...rows.map((e) => [
        x.student(e.student_id).code,
        x.student(e.student_id).name,
        x.course(e.course_id).name,
        e.date_joined,
        e.fee / 100,
        e.discount / 100,
        x.paid(e) / 100,
        x.due(e) / 100,
        x.status(e),
        e.status,
        d.profile.currency,
      ]),
    ]);
  }
  return (
    <>
      <Heading
        title="Enrollments"
        desc={
          count(x.live.length) +
          " registrations · " +
          x.money(x.received) +
          " received · " +
          x.money(x.outstanding) +
          " outstanding"
        }
      >
        <button onClick={exportRows}>
          <Download />
          Export
        </button>
        {can("register") && (
          <button className="primary" onClick={() => open({ type: "enroll" })}>
            <Plus />
            New enrollment
          </button>
        )}
      </Heading>
      <div className="panel listpanel">
        <div className="tools">
          <SearchBox value={q} set={search} />
          <Filter
            label="All courses"
            value={course}
            set={filter}
            list={d.courses.map((c) => c.name)}
          />
          <Filter
            label="All payments"
            value={payment}
            set={set}
            list={["Outstanding", "Paid", "Pending", "Partial", "Cancelled"]}
          />
        </div>
        <EnrollmentTable rows={rows} reset={[q, payment, course].join()} />
      </div>
    </>
  );
}
export function EnquiryTable({
  rows,
  reset,
}: {
  rows: Enquiry[];
  reset?: string;
}) {
  const { d, x, open } = useApp();
  return (
    <Grid<Enquiry>
      rows={rows}
      reset={reset}
      cols={[
        [
          "Student",
          (q) => <Person s={x.student(q.student_id)} />,
          (q) => x.student(q.student_id).name,
        ],
        [
          "Course",
          (q) => (
            <>
              {x.course(q.course_id).name}
              <small>
                {q.source} · {date(q.opened)}
              </small>
            </>
          ),
          (q) => x.course(q.course_id).name,
        ],
        ["Status", (q) => <Tag value={q.status} />, (q) => q.status],
        [
          "Follow-up",
          (q) => (
            <span
              className={q.follow_up && q.follow_up < d.today ? "overdue" : ""}
            >
              {date(q.follow_up)}
            </span>
          ),
          (q) => q.follow_up || "9999",
        ],
        [
          "Actions",
          (q) => (
            <div className="actions">
              <button onClick={() => open({ type: "enquiry", item: q })}>
                View
              </button>
              {!["Not interested", "Enrolled"].includes(q.status) && (
                <>
                  <button
                    className="link"
                    onClick={() => open({ type: "enroll", q })}
                  >
                    Convert
                  </button>
                  {x.allowed(
                    x.student(q.student_id),
                    x.course(q.course_id),
                  ) && (
                    <button
                      className="icon"
                      aria-label="Draft reply"
                      onClick={() =>
                        open({
                          type: "draft",
                          student_id: q.student_id,
                          course_id: q.course_id,
                        })
                      }
                    >
                      <Sparkles />
                    </button>
                  )}
                </>
              )}
            </div>
          ),
        ],
      ]}
    />
  );
}
export function Enquiries() {
  const { d, x, open } = useApp();
  const [q, search] = useState(""),
    [status, set] = useState(""),
    [due, toggle] = useState(useApp().initialFilter === "Due");
  const rows = (
    due ? x.follow.filter((e) => e.follow_up! <= d.today) : d.enquiries
  ).filter(
    (e) =>
      match(
        q,
        x.student(e.student_id).name,
        x.student(e.student_id).code,
        x.course(e.course_id).name,
        e.source,
      ) &&
      (!status || status === e.status),
  );
  return (
    <>
      <Heading
        title="Enquiries"
        desc="Review interest, follow up and convert registrations."
      >
        <button className="primary" onClick={() => open({ type: "enquiry" })}>
          <Plus />
          New enquiry
        </button>
      </Heading>
      <div className="panel listpanel">
        <div className="tools">
          <SearchBox
            value={q}
            set={search}
            hint="Search student, course or source"
          />
          <Filter
            value={status}
            set={set}
            list={[...stages, "Enrolled"]}
            label="All stages"
          />
          <label className="check">
            <input
              type="checkbox"
              checked={due}
              onChange={(e) => toggle(e.target.checked)}
            />
            Due now
          </label>
        </div>
        <EnquiryTable rows={rows} reset={[q, status, due].join()} />
      </div>
    </>
  );
}
