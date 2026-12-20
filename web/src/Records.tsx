import { useState } from "react";
import { Download, Sparkles } from "lucide-react";
import {
  api,
  Modal,
  Student,
  Course,
  Enquiry,
  Enrollment,
  match,
  stages,
  methods,
  useApp,
  useCan,
  date,
  download,
} from "./data";
import { Input, Field, Form, Box, Options, Pairs, Grid, Score } from "./ui";
import { headers, EnrollmentTable, EnquiryTable } from "./Lists";

const str = (f: FormData, k: string) => String(f.get(k) || "");
const amount = (f: FormData, k: string) => Math.round(Number(f.get(k)) * 100);
function Money({
  name,
  label,
  value = 0,
  max = 10000000,
}: {
  name: string;
  label: string;
  value?: number;
  max?: number;
}) {
  return (
    <Input
      label={label}
      name={name}
      type="number"
      min="0"
      max={max}
      step="0.01"
      defaultValue={value}
      required
    />
  );
}
function Notes({
  value = "",
  name = "notes",
  label = "Notes",
}: {
  value?: string;
  name?: string;
  label?: string;
}) {
  return (
    <Field full label={label}>
      <textarea maxLength={1500} rows={3} name={name} defaultValue={value} />
    </Field>
  );
}
function useSave() {
  const { refresh, open, notify } = useApp();
  return async (path: string, body: unknown, method = "POST") => {
    await api(path, body, method);
    open(null);
    try {
      await refresh();
      notify("Changes saved");
    } catch {
      notify("Saved. Refresh to update your view.");
    }
  };
}
function StudentForm({ s }: { s?: Student }) {
  const save = useSave();
  return (
    <Box title={s ? "Edit student" : "Add student"}>
      <Form
        submit={async (f) =>
          save(
            s ? "students/" + s.id : "students",
            { ...Object.fromEntries(f), consent: f.has("consent") },
            s ? "PUT" : "POST",
          )
        }
      >
        <Input name="code" label="Student ID" defaultValue={s?.code} required />
        <Input name="name" label="Full name" defaultValue={s?.name} required />
        <Input
          name="email"
          type="email"
          label="Email"
          defaultValue={s?.email || ""}
        />
        <Input
          name="phone"
          type="tel"
          label="Phone with country code"
          defaultValue={s?.phone || ""}
        />
        <Input
          name="department"
          label="Department"
          defaultValue={s?.department}
        />
        <Input name="year" label="Year of study" defaultValue={s?.year} />
        <Input name="semester" label="Semester" defaultValue={s?.semester} />
        <Input
          name="previous"
          label="Previous courses"
          maxLength={300}
          defaultValue={s?.previous}
        />
        <Input
          name="interests"
          label="Declared interests"
          full
          maxLength={300}
          defaultValue={s?.interests}
        />
        <Notes value={s?.notes} />
        <label className="check full">
          <input type="checkbox" name="consent" defaultChecked={s?.consent} />
          Contact permission recorded
        </label>
        <p className="full">
          Withdrawing permission clears follow-ups. Edits clear this student’s
          saved AI matches.
        </p>
      </Form>
    </Box>
  );
}
function CourseForm({ c }: { c?: Course }) {
  const save = useSave(),
    { d } = useApp();
  return (
    <Box title={c ? "Edit course" : "Add course"}>
      <Form
        submit={(f) =>
          save(
            c ? "courses/" + c.id : "courses",
            {
              ...Object.fromEntries(f),
              fee: amount(f, "fee"),
              capacity: Number(f.get("capacity")),
              start: str(f, "start") || null,
              end: str(f, "end") || null,
              deadline: str(f, "deadline") || null,
            },
            c ? "PUT" : "POST",
          )
        }
      >
        <Input
          name="name"
          label="Course name"
          required
          defaultValue={c?.name}
        />
        <Input name="category" label="Category" defaultValue={c?.category} />
        <Money
          name="fee"
          label={"Course fee · " + d.profile.currency}
          value={(c?.fee || 0) / 100}
        />
        <Input
          name="capacity"
          label="Seats"
          type="number"
          min={1}
          required
          defaultValue={c?.capacity ?? 50}
        />
        <Input name="duration" label="Duration" defaultValue={c?.duration} />
        <Input
          name="instructor"
          label="Instructor"
          defaultValue={c?.instructor}
        />
        <Input
          name="start"
          label="Start date"
          type="date"
          defaultValue={c?.start || ""}
        />
        <Input
          name="end"
          label="End date"
          type="date"
          defaultValue={c?.end || ""}
        />
        <Input
          name="deadline"
          label="Registration deadline"
          type="date"
          defaultValue={c?.deadline || ""}
        />
        <Field label="Status">
          <select name="status" defaultValue={c?.status}>
            <Options list={["Active", "Upcoming", "Closed"]} />
          </select>
        </Field>
        <Input
          full
          name="eligibility"
          label="Eligibility"
          defaultValue={c?.eligibility}
        />
        <Notes name="description" label="Description" value={c?.description} />
        <p className="full">
          Catalog changes clear saved matches. Existing registrations retain
          their original fees.
        </p>
      </Form>
    </Box>
  );
}
function PersonLookup({
  id,
  set,
  locked = false,
}: {
  id: number;
  set: (v: number) => void;
  locked?: boolean;
}) {
  const { d, x } = useApp(),
    [q, search] = useState("");
  const options = d.students
    .filter((s) => match(q, s.code, s.name, s.email, s.phone))
    .slice(0, 8);
  return (
    <div className="full lookup">
      {id ? (
        <div className="line">
          <b>
            {x.student(id).name} · {x.student(id).code}
          </b>
          {!locked && (
            <button type="button" onClick={() => set(0)}>
              Change student
            </button>
          )}
        </div>
      ) : (
        <>
          <Input
            label="Find a roster student"
            placeholder="Name, ID, email or phone"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div>
            {options.map((s) => (
              <button key={s.id} type="button" onClick={() => set(s.id)}>
                {s.name} · {s.code}
              </button>
            ))}
            {!options.length && <p>Add the student to the roster first.</p>}
          </div>
        </>
      )}
    </div>
  );
}
function CourseSelect({
  id,
  set,
  locked = false,
  available = false,
}: {
  id: number;
  set: (v: number) => void;
  locked?: boolean;
  available?: boolean;
}) {
  const { d } = useApp();
  return (
    <Field label="Course" full>
      <select
        value={id || ""}
        required
        disabled={locked}
        onChange={(e) => set(+e.target.value)}
      >
        <option value="">Choose a course</option>
        {d.courses
          .filter((c) => !available || c.available || c.id === id)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </select>
    </Field>
  );
}
function EnquiryForm({
  q,
  sid,
  cid,
}: {
  q?: Enquiry;
  sid?: number;
  cid?: number;
}) {
  const { x, d } = useApp(),
    save = useSave();
  const [student, set] = useState(q?.student_id || sid || 0),
    [course, pick] = useState(q?.course_id || cid || 0),
    [stage, change] = useState(q?.status || "New");
  if (q?.status === "Enrolled")
    return (
      <Box title="Converted enquiry">
        <Pairs
          items={[
            ["Student", x.student(student).name],
            ["Course", x.course(course).name],
            ["Opened", date(q.opened)],
            ["Source", q.source],
            ["Last contact", date(q.last_contact)],
            ["Notes", q.notes],
          ]}
        />
      </Box>
    );
  return (
    <Box title={q ? "Enquiry details" : "New enquiry"}>
      <Form
        submit={async (f) => {
          if (!student) throw Error("Choose a student");
          await save(
            q ? "enquiries/" + q.id : "enquiries",
            {
              student_id: student,
              course_id: course,
              status: stage,
              source: str(f, "source"),
              opened: str(f, "opened"),
              last_contact: str(f, "last_contact") || null,
              follow_up: str(f, "follow_up") || null,
              notes: str(f, "notes"),
            },
            q ? "PUT" : "POST",
          );
        }}
      >
        <PersonLookup id={student} set={set} locked={!!q} />
        <CourseSelect id={course} set={pick} locked={!!q} />
        <Input
          label="Enquiry date"
          type="date"
          name="opened"
          required
          defaultValue={q?.opened || d.today}
          max={d.today}
        />
        <Input
          label="Source"
          name="source"
          defaultValue={q?.source || (cid && sid ? "AI review" : "Walk-in")}
          required
        />
        <Field label="Status">
          <select value={stage} onChange={(e) => change(e.target.value)}>
            <Options list={stages} />
          </select>
        </Field>
        <Input
          label="Last contacted"
          type="date"
          name="last_contact"
          max={d.today}
          defaultValue={q?.last_contact || ""}
        />
        <Input
          label="Next follow-up"
          type="date"
          name="follow_up"
          disabled={
            !student ||
            !x.student(student).consent ||
            stage === "Not interested"
          }
          defaultValue={q?.follow_up || ""}
        />
        <Notes value={q?.notes} />
      </Form>
    </Box>
  );
}
function Register({ m }: { m: Extract<Modal, { type: "enroll" }> }) {
  const can = useCan();
  const { x, d } = useApp(),
    save = useSave();
  const [student, set] = useState(m.q?.student_id || m.student_id || 0),
    [course, pick] = useState(m.q?.course_id || m.course_id || 0);
  const [values, update] = useState({ discount: 0, paid: 0 });
  const c = x.course(course);
  const { discount, paid } = values;
  const netFee =
    c && discount >= 0 && discount <= c.fee ? c.fee - discount : undefined;
  const limits = {
    discount: c ? c.fee / 100 : undefined,
    paid: netFee === undefined ? undefined : netFee / 100,
  };
  return (
    <Box title={m.q ? "Convert enquiry" : "New enrollment"}>
      <Form
        label="Confirm enrollment"
        submit={async (f) => {
          if (!student || !c?.available)
            throw Error("Select a student and an open course");
          await save("enrollments", {
            student_id: student,
            course_id: course,
            expected_fee: c.fee,
            discount: amount(f, "discount"),
            paid: amount(f, "paid"),
            date_joined: str(f, "date_joined"),
            method: str(f, "method"),
            remarks: str(f, "remarks"),
            enquiry_id: m.q?.id,
          });
        }}
      >
        <PersonLookup id={student} set={set} locked={!!m.q} />
        <CourseSelect id={course} set={pick} locked={!!m.q} available />
        {c && (
          <div className="full notice">
            {c.available
              ? x.money(c.fee) +
                " · " +
                (c.capacity - x.seats(c.id)) +
                " places left"
              : "Registration closed"}
            {c.eligibility && <p>Check eligibility · {c.eligibility}</p>}
          </div>
        )}
        <Input
          label="Date joined"
          name="date_joined"
          type="date"
          min={m.q?.opened}
          max={d.today}
          required
          defaultValue={d.today}
        />
        {can("finance") && (
          <Field label="Payment method">
            <select name="method">
              <Options list={methods} />
            </select>
          </Field>
        )}
        {!can("finance") && (
          <p className="full">
            Register at the listed fee. Finance can record a payment after
            enrollment.
          </p>
        )}
        {can("finance") &&
          (["discount", "paid"] as const).map((k) => (
            <Input
              key={k}
              name={k}
              label={k === "paid" ? "Amount received" : "Discount"}
              type="number"
              min={0}
              max={limits[k]}
              disabled={!c?.available}
              step="0.01"
              required
              defaultValue={0}
              onChange={(e) => {
                const { valueAsNumber, validity } = e.currentTarget;
                const cents = validity.stepMismatch
                  ? NaN
                  : Math.round(valueAsNumber * 100);
                update({ ...values, [k]: cents });
              }}
            />
          ))}
        <b className="full" aria-live="polite">
          {!c?.available
            ? "Choose an open course to see the balance."
            : netFee === undefined
              ? "Enter a discount between zero and the course fee."
              : !(paid >= 0 && paid <= netFee)
                ? "Enter a payment between zero and the discounted fee."
                : "Balance · " + x.money(netFee - paid)}
        </b>
        <Notes value="" name="remarks" label="Remarks" />
      </Form>
    </Box>
  );
}
function Registration({ e, payment }: { e: Enrollment; payment: boolean }) {
  const can = useCan();
  const { x, d, open } = useApp(),
    save = useSave();
  const s = x.student(e.student_id),
    c = x.course(e.course_id);
  return (
    <Box title={payment ? "Record installment" : "Enrollment details"}>
      <h3>
        {s.name} · {c.name}
      </h3>
      <Pairs
        items={[
          ["Joined", date(e.date_joined)],
          ["Original fee", x.money(e.fee)],
          ["Discount", x.money(e.discount)],
          ["Balance", x.money(x.due(e))],
        ]}
      />
      {payment ? (
        <Form
          label="Record payment"
          submit={(f) =>
            save("enrollments/" + e.id + "/payments", {
              amount: amount(f, "amount"),
              expected_due: x.due(e),
              method: str(f, "method"),
            })
          }
        >
          <Money
            label="Amount received"
            name="amount"
            max={x.due(e) / 100}
            value={x.due(e) / 100}
          />
          <Field label="Method">
            <select name="method">
              <Options list={methods} />
            </select>
          </Field>
          <p className="full">
            Confirm receipt first. Payments cannot be reversed here.
          </p>
        </Form>
      ) : (
        <>
          {d.payments
            .filter((p) => p.enrollment_id === e.id)
            .map((p) => (
              <div key={p.id} className="line">
                {date(p.paid_on)} · {p.method}
                <b>{x.money(p.amount)}</b>
              </div>
            ))}
          {can("finance") && x.due(e) > 0 && (
            <div className="actions my-4">
              <button onClick={() => open({ type: "payment", item: e })}>
                Record payment
              </button>
              {can("ai") && x.allowed(s, c) && (
                <button
                  onClick={() =>
                    open({
                      type: "draft",
                      student_id: s.id,
                      course_id: c.id,
                      reminder: true,
                    })
                  }
                >
                  <Sparkles />
                  Draft reminder
                </button>
              )}
            </div>
          )}
          {!can("catalog") ? (
            <p>Status · {e.status}</p>
          ) : e.live ? (
            <Form
              submit={(f) =>
                save("enrollments/" + e.id, Object.fromEntries(f), "PUT")
              }
            >
              <Field label="Status">
                <select name="status" defaultValue={e.status}>
                  <Options
                    list={
                      x.paid(e)
                        ? ["Active", "Completed"]
                        : ["Active", "Completed", "Cancelled"]
                    }
                  />
                </select>
              </Field>
              <p>
                Cancellation is permanent and applies only to unpaid
                registrations.
              </p>
              <Notes name="remarks" label="Remarks" value={e.remarks} />
            </Form>
          ) : (
            <p>Cancelled · {e.remarks}</p>
          )}
        </>
      )}
    </Box>
  );
}
function History({ s, c }: { s?: Student; c?: Course }) {
  const can = useCan();
  const { d, x, open } = useApp();
  const filter = (e: { student_id: number; course_id: number }) =>
    s ? e.student_id === s.id : e.course_id === c?.id;
  const es = d.enrollments.filter(filter);
  return (
    <Box wide title={s ? s.name : c!.name}>
      {s && !can("records") && (
        <Pairs
          items={[
            ["Student ID", s.code],
            ["Department", s.department],
          ]}
        />
      )}
      {s && can("records") && (
        <>
          <Pairs
            items={[
              ["Student ID", s.code],
              ["Email", s.email],
              ["Phone", s.phone],
              ["Department", s.department],
              ["Year", s.year],
              ["Semester", s.semester],
              ["Interests", s.interests],
              ["Prior courses", s.previous],
              ["Notes", s.notes],
              ["Contact", s.consent ? "Permitted" : "Off"],
            ]}
          />
          <div className="actions">
            <button onClick={() => open({ type: "student", item: s })}>
              Edit student
            </button>
            <button onClick={() => open({ type: "enquiry", student_id: s.id })}>
              Add enquiry
            </button>
            <button onClick={() => open({ type: "enroll", student_id: s.id })}>
              Enroll
            </button>
          </div>
        </>
      )}
      {c && (
        <>
          <p>{c.description}</p>
          <Pairs
            items={[
              ["Category", c.category],
              ["Course fee", x.money(c.fee)],
              ["Duration", c.duration],
              ["Instructor", c.instructor],
              ["Dates", date(c.start) + " – " + date(c.end)],
              ["Deadline", date(c.deadline)],
              ["Eligibility", c.eligibility],
              ["Seats left", String(c.capacity - x.seats(c.id))],
              ["Collected", x.money(es.reduce((n, e) => n + x.paid(e), 0))],
              ["Due", x.money(es.reduce((n, e) => n + x.due(e), 0))],
            ]}
          />
          <div className="actions">
            {can("catalog") && (
              <button onClick={() => open({ type: "course", item: c })}>
                Edit course
              </button>
            )}
            {can("register") && (
              <button
                disabled={!c.available}
                onClick={() => open({ type: "enroll", course_id: c.id })}
              >
                Enroll student
              </button>
            )}
          </div>
        </>
      )}
      <h3 className="my-4">Enrollment history</h3>
      <EnrollmentTable rows={es} />
      {can("records") && (
        <>
          <h3 className="my-4">Enquiries</h3>
          <EnquiryTable rows={d.enquiries.filter(filter)} />
          <h3 className="my-4">Suggestions</h3>
          <Grid
            rows={x.ranked.filter((r) =>
              s ? r.student_id === s.id : r.course === c?.id,
            )}
            cols={[
              [
                "Match",
                (r) =>
                  s
                    ? r.course
                      ? x.course(r.course).name
                      : "Unknown"
                    : x.student(r.student_id).name,
              ],
              ["Priority", (r) => <Score v={r.score} />],
              [
                "Review",
                (r) => (
                  <button
                    onClick={() => open({ type: "recommendation", item: r })}
                  >
                    View
                  </button>
                ),
              ],
            ]}
          />
        </>
      )}
    </Box>
  );
}
function ImportBox() {
  const { refresh } = useApp();
  const [report, set] = useState<{ added: number; errors: string[] }>();
  return (
    <Box title="Import students">
      {report ? (
        <>
          <h3>
            {report.added} added · {report.errors.length} rejected
          </h3>
          {!!report.errors.length && (
            <button
              className="my-3"
              onClick={() =>
                download(
                  "rejected-rows",
                  report.errors.map((s) => [s]),
                )
              }
            >
              Download errors
            </button>
          )}
          {report.errors.slice(0, 40).map((e) => (
            <p key={e}>{e}</p>
          ))}
        </>
      ) : (
        <>
          <button
            className="mb-4"
            onClick={() => download("student-template", [Array.from(headers)])}
          >
            <Download />
            CSV template
          </button>
          <Form
            label="Import valid rows"
            submit={async (f) => {
              set(await api<{ added: number; errors: string[] }>("import", f));
              await refresh();
            }}
          >
            <Input
              full
              type="file"
              name="file"
              label="CSV or XLSX · 5 MB maximum"
              required
              accept=".xlsx,.csv"
            />
            <p className="full">
              Use code and name at minimum. Use yes or no for consent. Save
              phone numbers as text with a country code. Duplicate codes, emails
              and phone numbers are skipped. Up to 10,000 rows.
            </p>
          </Form>
        </>
      )}
    </Box>
  );
}
export function RecordBox({ m }: { m: Modal }) {
  const save = useSave();
  switch (m.type) {
    case "student":
      return <StudentForm s={m.item} />;
    case "profile":
      return <History s={m.item} />;
    case "course":
      return <CourseForm c={m.item} />;
    case "courseDetails":
      return <History c={m.item} />;
    case "enquiry":
      return <EnquiryForm q={m.item} sid={m.student_id} cid={m.course_id} />;
    case "enroll":
      return <Register m={m} />;
    case "registration":
    case "payment":
      return <Registration e={m.item} payment={m.type === "payment"} />;
    case "import":
      return <ImportBox />;
    case "delete":
      return (
        <Box title="Delete record?">
          <Form
            danger
            label="Delete permanently"
            submit={() => save(m.resource + "/" + m.id, {}, "DELETE")}
          >
            <p className="full">
              Remove {m.name}? This cannot be undone. Records linked to
              enquiries or enrollments are protected.
            </p>
          </Form>
        </Box>
      );
    default:
      return null;
  }
}
