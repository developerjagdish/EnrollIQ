import { createContext, useContext } from "react";
export type Student = {
  id: number;
  name: string;
  code: string;
  email: string | null;
  phone: string | null;
  department: string;
  year: string;
  semester: string;
  interests: string;
  previous: string;
  notes: string;
  consent: boolean;
};
export type Course = {
  id: number;
  name: string;
  fee: number;
  description: string;
  category: string;
  duration: string;
  eligibility: string;
  instructor: string;
  start: string | null;
  end: string | null;
  deadline: string | null;
  capacity: number;
  status: string;
  available: boolean;
};
export type Pair = { student_id: number; course_id: number };
export type Enquiry = Pair & {
  id: number;
  opened: string;
  source: string;
  status: string;
  last_contact: string | null;
  follow_up: string | null;
  notes: string;
};
export type Enrollment = Pair & {
  id: number;
  date_joined: string;
  fee: number;
  discount: number;
  status: string;
  remarks: string;
  live: true | null;
};
export type Payment = {
  id: number;
  enrollment_id: number;
  amount: number;
  method: string;
  paid_on: string;
};
export type Rec = {
  student_id: number;
  course: number | null;
  alternative: number | null;
  target: number;
  score: number | null;
  reason: string;
  strategy: string;
  created: string;
};
export type Profile = {
  name: string;
  email: string;
  college: string;
  year: string;
  currency: string;
  logo: string;
};
export type AI = {
  model: string;
  configured: boolean;
  ledger: string;
  budget: number;
  micros: number;
  requests: number;
  inputs: number;
  outputs: number;
  batch: number;
};
export type Role = "Lead" | "Manager" | "Admissions" | "Finance";
export type Member = {
  id: number;
  name: string;
  role: Role;
  active: boolean;
  email?: string;
  revision?: number;
  last_login?: string;
  must_change?: boolean;
  setup_expired?: boolean;
  signed_in?: boolean;
};
export type Task = {
  id: number;
  title: string;
  notes: string;
  due: string;
  priority: string;
  status: string;
  assignee: number;
  revision: number;
};
export type State = {
  me: { id: number; role: Role; rights: string[] };
  team: Member[];
  tasks: Task[];
  today: string;
  expires: string;
  students: Student[];
  courses: Course[];
  enrollments: Enrollment[];
  enquiries: Enquiry[];
  payments: Payment[];
  recommendations: Rec[];
  profile: Profile;
  ai: AI;
};
export type View =
  | "Dashboard"
  | "Tasks"
  | "Reports"
  | "Team"
  | "Activity"
  | "Students"
  | "Courses"
  | "Enrollments"
  | "Enquiries"
  | "AI Intelligence"
  | "Settings";
export type WorkModal =
  | { type: "member"; item?: Member }
  | { type: "reset" | "revoke"; item: Member }
  | { type: "task"; item?: Task };
export type Modal =
  | WorkModal
  | { type: "student"; item?: Student }
  | { type: "profile"; item: Student }
  | { type: "course"; item?: Course }
  | { type: "courseDetails"; item: Course }
  | { type: "enroll"; q?: Enquiry; student_id?: number; course_id?: number }
  | { type: "payment" | "registration"; item: Enrollment }
  | { type: "enquiry"; item?: Enquiry; student_id?: number; course_id?: number }
  | { type: "draft"; student_id: number; course_id: number; reminder?: boolean }
  | { type: "import" | "assistant" | "insights" }
  | { type: "recommendation"; item: Rec }
  | { type: "delete"; resource: string; id: number; name: string };
export const stages = [
  "New",
  "Contacted",
  "Interested",
  "Follow-up later",
  "No response",
  "Not interested",
];
export const methods = ["Cash", "UPI", "Card", "Transfer", "Other"];
export const count = (v: number) => v.toLocaleString("en-IN");
export function date(v?: string | null) {
  return v
    ? new Date(v.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
}
export const band = (n: number | null) =>
  n === null
    ? "Unknown"
    : n >= 90
      ? "Very high"
      : n >= 80
        ? "High"
        : n >= 50
          ? "Medium"
          : "Low";
export const match = (q: string, ...fields: unknown[]) =>
  fields.join(" ").toLowerCase().includes(q.toLowerCase().trim());
export function derive(d: State) {
  const students = new Map(d.students.map((s) => [s.id, s]));
  const courses = new Map(d.courses.map((c) => [c.id, c]));
  const student = (id: number) => students.get(id)!;
  const course = (id: number) => courses.get(id)!;
  const live = d.enrollments.filter((e) => e.live);
  const enrolled = new Set(live.map((e) => e.student_id));
  const amounts = new Map<number, number>();
  for (const p of d.payments)
    amounts.set(
      p.enrollment_id,
      (amounts.get(p.enrollment_id) || 0) + p.amount,
    );
  const paid = (e: Enrollment) => amounts.get(e.id) || 0;
  const due = (e: Enrollment) => (e.live ? e.fee - e.discount - paid(e) : 0);
  const status = (e: Enrollment) =>
    !e.live ? "Cancelled" : !due(e) ? "Paid" : paid(e) ? "Partial" : "Pending";
  const received = d.payments.reduce((n, p) => n + p.amount, 0);
  const outstanding = live.reduce((n, e) => n + due(e), 0);
  const seats = (id: number) => live.filter((e) => e.course_id === id).length;
  const money = (n: number) =>
    new Intl.NumberFormat(d.profile.currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency: d.profile.currency,
      minimumFractionDigits: n % 100 ? 2 : 0,
    }).format(n / 100);
  const ranked = [...d.recommendations].sort(
    (a, b) => (b.score ?? -1) - (a.score ?? -1),
  );
  const follow = d.enquiries
    .filter(
      (q) =>
        q.follow_up &&
        student(q.student_id).consent &&
        !["Enrolled", "Not interested"].includes(q.status),
    )
    .sort((a, b) => a.follow_up!.localeCompare(b.follow_up!));
  const declined = new Set(
    d.enquiries
      .filter((q) => q.status === "Not interested")
      .map((q) => q.student_id + "-" + q.course_id),
  );
  const allowed = (s: Student, c: Course) =>
    s.consent && !declined.has(s.id + "-" + c.id);
  return {
    student,
    course,
    live,
    enrolled,
    paid,
    due,
    status,
    received,
    outstanding,
    seats,
    money,
    ranked,
    follow,
    allowed,
  };
}
export type Workspace = {
  d: State;
  x: ReturnType<typeof derive>;
  open: (m: Modal | null) => void;
  refresh: () => Promise<void>;
  notify: (s: string) => void;
  go: (v: View, filter?: string) => void;
  initialFilter: string;
  selected: number[];
  select: (ids: number[]) => void;
  signout: () => void;
};
export const Context = createContext<Workspace>(null!);
export function useCan() {
  const { d } = useApp();
  return (permission: string) => d.me.rights.includes(permission);
}
export function useApp() {
  return useContext(Context);
}
let expectedUser: number | undefined;
export function bindAccount(id?: number) {
  expectedUser = id;
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  const upload = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      "X-EnrollIQ": "1",
      ...(expectedUser !== undefined
        ? { "X-Workspace-User": String(expectedUser) }
        : {}),
      ...(!upload && body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: upload ? body : JSON.stringify(body),
  });
  if (!r.ok) {
    if (r.status === 401 && path !== "login")
      window.dispatchEvent(new Event("expired"));
    const obj = await r.json().catch(() => ({}));
    throw new Error(
      typeof obj.detail === "string"
        ? obj.detail
        : "Request failed (" + r.status + "). Please retry.",
    );
  }
  return r.json();
}
export function download(name: string, data: unknown[][]) {
  const csv = data
    .map((row) =>
      row
        .map((v) => {
          const s = String(v ?? "");
          return (
            '"' +
            (/^\s*[=+@-]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
