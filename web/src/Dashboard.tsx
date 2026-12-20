import { useState } from "react";
import {
  Users,
  GraduationCap,
  UserRoundPlus,
  Wallet,
  BookOpen,
  MessagesSquare,
  ChartNoAxesCombined,
  Clock3,
  Sparkles,
  Plus,
  ArrowUpRight,
  ArrowRight,
  ClipboardList,
  CalendarDays,
  FileChartColumn,
} from "lucide-react";
import {
  AreaChart,
  Area,
  Tooltip,
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useApp, count, View, date } from "./data";
import { Panel, Heading, Person, Tag } from "./ui";

function Bars({
  items,
  money = false,
}: {
  items: [string, number][];
  money?: boolean;
}) {
  const { x } = useApp();
  const max = Math.max(1, ...items.map((i) => i[1]));
  return (
    <div className="bars">
      {items
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <progress max={max} value={v} />
            <b>{money ? x.money(v) : count(v)}</b>
          </div>
        ))}
      {!items.length && <p>No activity yet</p>}
    </div>
  );
}
export function Dashboard() {
  const { d, x, open, go } = useApp();
  const finance = d.me.role === "Finance";
  const mine = d.tasks.filter(
    (t) => t.status !== "Done" && t.assignee === d.me.id,
  );
  const overdue = d.tasks.filter((t) => t.status !== "Done" && t.due < d.today);
  const [period, set] = useState("6");
  const total = d.students.length,
    n = x.enrolled.size,
    pct = total ? Math.round((n * 1000) / total) / 10 : 0;
  const split = [
    { name: "Enrolled", value: n },
    { name: "Non-enrolled", value: total - n },
  ];
  const metrics: [string, string, typeof Users, View][] = [
    ["Total students", count(total), Users, "Students"],
    ["Enrolled", count(n), GraduationCap, "Enrollments"],
    ["Non-enrolled", count(total - n), UserRoundPlus, "Students"],
    ["Revenue collected", x.money(x.received), Wallet, "Enrollments"],
    ["Courses", count(d.courses.length), BookOpen, "Courses"],
    ["Enquiries", count(d.enquiries.length), MessagesSquare, "Enquiries"],
    ["Enrollment rate", pct + "%", ChartNoAxesCombined, "Students"],
    ["Pending fees", x.money(x.outstanding), Clock3, "Enrollments"],
  ];
  const months = Array.from({ length: +period }, (_, i) => {
    const t = new Date(d.today.slice(0, 7) + "-01T00:00:00Z");
    t.setUTCMonth(t.getUTCMonth() - Number(period) + 1 + i);
    return {
      month: t.toLocaleString("en", { month: "short", timeZone: "UTC" }),
      Registrations: x.live.filter((e) =>
        e.date_joined.startsWith(t.toISOString().slice(0, 7)),
      ).length,
    };
  });
  const latest = [...x.live]
    .sort((a, b) => b.date_joined.localeCompare(a.date_joined))
    .slice(0, 5);
  const top = x.ranked.filter(
    (r) => r.score !== null && r.score >= 80 && r.target === 0,
  );
  const departments = new Map<string, number>(),
    stages = new Map<string, number>();
  for (const id of x.enrolled) {
    const name = x.student(id).department || "Unassigned";
    departments.set(name, (departments.get(name) || 0) + 1);
  }
  for (const q of d.enquiries)
    stages.set(q.status, (stages.get(q.status) || 0) + 1);
  const link = (v: View) => (
    <button className="link" onClick={() => go(v)}>
      View all <ArrowUpRight />
    </button>
  );
  return (
    <>
      <Heading
        title="Dashboard"
        desc={
          d.profile.college +
          " · " +
          (finance ? "Fee collection" : "Certificate programs") +
          " · All time"
        }
      >
        {!finance && (
          <button onClick={() => open({ type: "insights" })}>
            <Sparkles className="text-indigo-600" />
            AI insights
          </button>
        )}
        {!finance && (
          <button className="primary" onClick={() => open({ type: "enroll" })}>
            <Plus />
            New enrollment
          </button>
        )}
        {finance && (
          <>
            <button onClick={() => go("Reports")}>
              <FileChartColumn />
              Reports
            </button>
            <button
              className="primary"
              onClick={() => go("Enrollments", "Outstanding")}
            >
              Review balances <ArrowRight />
            </button>
          </>
        )}
      </Heading>
      <div className="metrics">
        {(finance
          ? ([
              [
                "Registrations",
                count(x.live.length),
                GraduationCap,
                "Enrollments",
              ],
              ["Received", x.money(x.received), Wallet, "Enrollments"],
              ["Outstanding", x.money(x.outstanding), Clock3, "Enrollments"],
              [
                "Paid in full",
                count(x.live.filter((e) => !x.due(e)).length),
                ChartNoAxesCombined,
                "Enrollments",
              ],
            ] as typeof metrics)
          : metrics
        ).map(([k, v, Icon, page], i) => (
          <button
            key={k}
            className="metric"
            onClick={() =>
              go(
                page,
                finance
                  ? i === 2
                    ? "Outstanding"
                    : i === 3
                      ? "Paid"
                      : ""
                  : i === 2
                    ? "Non-enrolled"
                    : i === 7
                      ? "Outstanding"
                      : "",
              )
            }
          >
            <span className={"tile a" + (i % 4)}>
              <Icon />
            </span>
            <span>
              {k}
              <strong>{v}</strong>
            </span>
          </button>
        ))}
      </div>
      <div className="dayline">
        <span>
          <CalendarDays />
          {date(d.today)}
        </span>
        <button onClick={() => go("Tasks", "Mine")}>
          <ClipboardList />
          {mine.length} assigned to me
        </button>
        {!!overdue.length && (
          <button className="red" onClick={() => go("Tasks", "Overdue")}>
            {overdue.length} overdue
          </button>
        )}
        {!finance && (
          <button onClick={() => go("Enquiries", "Due")}>
            {x.follow.filter((q) => q.follow_up! <= d.today).length} follow-ups
            due
            <ArrowUpRight />
          </button>
        )}
        {d.me.rights.includes("assign") && (
          <button className="addtask" onClick={() => open({ type: "task" })}>
            <Plus />
            Assign task
          </button>
        )}
      </div>
      <div className="split">
        <Panel
          title="Enrollment trends"
          action={
            <select
              aria-label="Trend period"
              value={period}
              onChange={(e) => set(e.target.value)}
            >
              {[3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  Last {n} months
                </option>
              ))}
            </select>
          }
        >
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={months}
                margin={{ top: 10, right: 14, bottom: 0, left: -20 }}
              >
                <defs>
                  <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9079fe" stopOpacity={0.9} />
                    <stop
                      offset="100%"
                      stopColor="#9079fe"
                      stopOpacity={0.25}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#c8c8bd"
                  vertical={false}
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Area
                  isAnimationActive={false}
                  dataKey="Registrations"
                  type="linear"
                  stroke="#151515"
                  fill="url(#wash)"
                  strokeWidth={3}
                  dot={{ fill: "#ffcb31", r: 5, strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        {finance ? (
          <Panel title="Largest outstanding balances">
            {[...x.live]
              .filter((e) => x.due(e) > 0)
              .sort((a, b) => x.due(b) - x.due(a))
              .slice(0, 4)
              .map((e) => (
                <div className="line" key={e.id}>
                  <Person s={x.student(e.student_id)} />
                  <button onClick={() => open({ type: "payment", item: e })}>
                    {x.money(x.due(e))}
                  </button>
                </div>
              ))}
            {!x.outstanding && <p>No outstanding fees</p>}
          </Panel>
        ) : (
          <Panel title="Enrollment split">
            <div className="donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    isAnimationActive={false}
                    data={total ? split : [{ value: 1 }]}
                    innerRadius={57}
                    outerRadius={84}
                    startAngle={90}
                    endAngle={-270}
                    dataKey="value"
                    stroke="#181818"
                    strokeWidth={2.5}
                  >
                    <Cell fill={total ? "#9681ff" : "#e7ebf4"} />
                    <Cell fill="#ffdf69" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div>
                <strong>{pct}%</strong>
                <p>Enrolled</p>
              </div>
            </div>
            <div className="legend">
              {split.map((t) => (
                <span key={t.name}>
                  {t.name} <b>{count(t.value)}</b>
                </span>
              ))}
            </div>
          </Panel>
        )}
      </div>
      {!finance && (
        <button className="opportunity" onClick={() => go("AI Intelligence")}>
          <Sparkles />
          <span>
            <b>
              {top.length
                ? count(top.length) + " high-priority matches"
                : "Find enrollment opportunities"}
            </b>
            <small>
              {top.length
                ? "From saved all-course analyses • Review before contact"
                : "Review interest and enquiry history with Mistral."}
            </small>
          </span>
          <span>
            Opportunity finder <ArrowRight />
          </span>
        </button>
      )}
      <div className="twocol mt-5">
        <Panel title="Recent enrollments" action={link("Enrollments")}>
          {latest.map((e) => (
            <div className="line" key={e.id}>
              <Person s={x.student(e.student_id)} />
              <span>
                {x.course(e.course_id).name}
                <small>{date(e.date_joined)}</small>
              </span>
              <Tag value={x.status(e)} />
            </div>
          ))}
          {!latest.length && <p>No registrations yet</p>}
        </Panel>
        {!finance && (
          <Panel title="Follow-ups" action={link("Enquiries")}>
            {x.follow.slice(0, 5).map((q) => (
              <div className="line" key={q.id}>
                <Person s={x.student(q.student_id)} />
                <span>
                  {date(q.follow_up)}
                  {q.follow_up! < d.today && (
                    <small className="red">Overdue</small>
                  )}
                </span>
                <button onClick={() => open({ type: "enquiry", item: q })}>
                  Review
                </button>
              </div>
            ))}
            {!x.follow.length && <p>No scheduled follow-ups</p>}
          </Panel>
        )}
        <Panel title="Registrations by course">
          <Bars items={d.courses.map((c) => [c.name, x.seats(c.id)])} />
        </Panel>
        <Panel title="Revenue by course">
          <Bars
            money
            items={d.courses.map((c) => [
              c.name,
              x.live
                .filter((e) => e.course_id === c.id)
                .reduce((sum, e) => sum + x.paid(e), 0),
            ])}
          />
        </Panel>
        <Panel title="Enrolled students by department">
          <Bars items={[...departments]} />
        </Panel>
        {!finance && (
          <Panel title="Enquiry stages">
            <Bars items={[...stages]} />
          </Panel>
        )}
        {!finance && (
          <Panel title="Recent enquiries" action={link("Enquiries")}>
            {d.enquiries.slice(0, 5).map((q) => (
              <div className="line" key={q.id}>
                <Person s={x.student(q.student_id)} />
                {x.course(q.course_id).name}
                <Tag value={q.status} />
              </div>
            ))}
            {!d.enquiries.length && <p>No enquiries yet</p>}
          </Panel>
        )}
      </div>
    </>
  );
}
