import { createRoot } from "react-dom/client";
import { useState, useEffect, useMemo, useRef, FormEvent } from "react";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  GraduationCap,
  MessagesSquare,
  Sparkles,
  Settings as Cog,
  LogOut,
  Menu,
  Search,
  Bell,
  ArrowRight,
  CalendarDays,
  RefreshCw,
  Eye,
  EyeOff,
  ChevronRight,
  X,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./style.css";
import "./ink.css";
import {
  api,
  State,
  derive,
  View,
  Context,
  Modal,
  match,
  useApp,
} from "./data";
import { Input, Person } from "./ui";
import { lazy, Suspense } from "react";
const Dashboard = lazy(() =>
  import("./Dashboard").then((m) => ({ default: m.Dashboard })),
);
import { Students, Courses, Enrollments, Enquiries } from "./Lists";
import { Intelligence, AIBox } from "./Intelligence";
import { RecordBox } from "./Records";
import { Settings } from "./Settings";

const pages = {
  Dashboard,
  Students,
  Courses,
  Enrollments,
  Enquiries,
  "AI Intelligence": Intelligence,
  Settings,
};
const icons = [
  LayoutDashboard,
  Users,
  BookOpen,
  GraduationCap,
  MessagesSquare,
  Sparkles,
  Cog,
];
const views = Object.keys(pages) as View[];
const route = () =>
  views.find(
    (v) => v.toLowerCase().replace(" ", "-") === location.hash.slice(1),
  ) || "Dashboard";
function Brand() {
  return (
    <div className="brand">
      <img src="/icon.svg" alt="" />
      Enroll<span className="brandIQ">IQ</span>
    </div>
  );
}
function Login({
  load,
  initial,
}: {
  load: () => Promise<void>;
  initial: string;
}) {
  const [visible, reveal] = useState(false);
  const [busy, set] = useState(false),
    [error, err] = useState(initial);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(true);
    err("");
    try {
      await api("login", Object.fromEntries(new FormData(e.currentTarget)));
      await load();
    } catch (ex) {
      err((ex as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <main className="login">
      <div>
        <section className="poster">
          <Brand />
          <img src="/student.svg" alt="" />
          <span>enrolliq.cv</span>
        </section>
        <form onSubmit={submit}>
          <h1>Admin sign-in</h1>
          <p>Sign in to manage certificate programs.</p>
          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="username"
            required
          />
          <div className="password">
            <Input
              label="Password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="icon"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight />
          </button>
        </form>
      </div>
    </main>
  );
}
function Top({ view, toggle }: { view: View; toggle: () => void }) {
  const { d, x, open, refresh, notify } = useApp();
  const [query, set] = useState(""),
    [alerts, show] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    function close(e: PointerEvent) {
      if (!box.current?.contains(e.target as Node)) {
        set("");
        show(false);
      }
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const due = x.follow.filter((q) => q.follow_up! <= d.today);
  const students = query
    ? d.students
        .filter((s) => match(query, s.name, s.code, s.email, s.phone))
        .slice(0, 5)
    : [];
  const courses = query
    ? d.courses.filter((c) => match(query, c.name)).slice(0, 3)
    : [];
  return (
    <header
      ref={box}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          set("");
          show(false);
        }
      }}
    >
      <button className="icon toggle" aria-label="Menu" onClick={toggle}>
        <Menu />
      </button>
      <div className="crumb">
        Workspace <ChevronRight /> <b>{view}</b>
      </div>
      <div className="global">
        <Search />
        <input
          placeholder="Search students, courses…"
          aria-label="Search students and courses"
          value={query}
          onChange={(e) => {
            set(e.target.value);
            show(false);
          }}
        />
        {query && (
          <div className="dropdown" onClick={() => set("")}>
            {students.map((s) => (
              <Person s={s} key={s.id} />
            ))}
            {courses.map((c) => (
              <button
                key={c.id}
                onClick={() => open({ type: "courseDetails", item: c })}
              >
                {c.name}
              </button>
            ))}
            {!courses.length && !students.length && "No matches"}
          </div>
        )}
      </div>
      <button
        title="Refresh data"
        aria-label="Refresh data"
        className="icon"
        onClick={() =>
          refresh()
            .then(() => notify("Data refreshed"))
            .catch((e) => notify(e.message))
        }
      >
        <RefreshCw />
      </button>
      <button
        className="icon relative"
        aria-label="Follow-up reminders"
        onClick={() => {
          show(!alerts);
          set("");
        }}
      >
        <Bell />
        {!!due.length && <i />}
      </button>
      {alerts && (
        <div className="dropdown alerts">
          <b>{due.length} follow-ups due</b>
          {due.slice(0, 8).map((q) => (
            <button
              key={q.id}
              onClick={() => {
                show(false);
                open({ type: "enquiry", item: q });
              }}
            >
              {x.student(q.student_id).name} · {q.follow_up}
            </button>
          ))}
        </div>
      )}
      <button
        className="ask"
        aria-label="Ask EnrollIQ"
        onClick={() => open({ type: "assistant" })}
      >
        <Sparkles /> <span>Ask EnrollIQ</span>
      </button>
      <span className="datechip">
        <CalendarDays />
        {d.profile.year}
      </span>
    </header>
  );
}
function Shell({
  data,
  load,
  exit,
}: {
  data: State;
  load: () => Promise<void>;
  exit: () => void;
}) {
  const [v, view] = useState<View>(route),
    [modal, open] = useState<Modal | null>(null),
    [mobile, toggle] = useState(false),
    [toast, notify] = useState(""),
    [selected, select] = useState<number[]>([]);
  const x = useMemo(() => derive(data), [data]);
  function go(page: View, filter = "") {
    initialFilter.current = filter;
    location.hash = page.toLowerCase().replace(" ", "-");
    toggle(false);
    open(null);
  }
  useEffect(() => {
    function change() {
      view(route());
      open(null);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => notify(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const initialFilter = useRef("");
  const Page = pages[v],
    a = data.ai,
    p = data.profile;
  const aiModal =
    modal &&
    ["recommendation", "draft", "assistant", "insights"].includes(modal.type);
  return (
    <Context.Provider
      value={{
        d: data,
        x,
        open,
        refresh: load,
        notify,
        go,
        selected,
        select,
        signout: exit,
        initialFilter: initialFilter.current,
      }}
    >
      {mobile && (
        <button
          aria-label="Close menu"
          className="shade"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={mobile ? "visible" : ""}>
        <Brand />
        <div className="college">
          {p.logo ? <img src={p.logo} alt="" /> : <GraduationCap />}
          <span>
            {p.college}
            <small>Certificate programs</small>
          </span>
        </div>
        <nav>
          {views.map((page, i) => {
            const Icon = icons[i];
            return (
              <div key={page}>
                {[0, 5, 6].includes(i) && (
                  <small>
                    {i === 0 ? "Overview" : i === 5 ? "Intelligence" : "System"}
                  </small>
                )}
                <button
                  className={page === v ? "active" : ""}
                  onClick={() => go(page)}
                >
                  <Icon />
                  {page}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="spacer" />
        <button className="budget" onClick={() => go("Settings")}>
          <span>
            <Sparkles />
            AI budget<span>{a.ledger}</span>
          </span>
          <progress
            max={a.budget || 1}
            value={Math.min(a.micros / 10000, a.budget)}
          />
          <small>
            {"$"}
            {(a.micros / 1e6).toFixed(3)} of {"$"}
            {(a.budget / 100).toFixed(2)} estimated
          </small>
        </button>
        <div className="admin">
          <div className="avatar">{p.name.slice(0, 1)}</div>
          <div>
            {p.name}
            <small>enrolliq.cv</small>
          </div>
          <button
            title="Sign out"
            aria-label="Sign out"
            onClick={() =>
              api("logout", {})
                .then(exit)
                .catch((e) => notify(e.message))
            }
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <div className="shell">
        <Top view={v} toggle={() => toggle(!mobile)} />
        <main className="content">
          <Suspense
            fallback={
              <div className="skeleton">
                <div />
                <div />
              </div>
            }
          >
            <Page />
          </Suspense>
        </main>
      </div>
      {modal &&
        (aiModal ? (
          <AIBox key={modal.type} m={modal} />
        ) : (
          <RecordBox key={modal.type} m={modal} />
        ))}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button aria-label="Dismiss" onClick={() => notify("")}>
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
function App() {
  const [data, set] = useState<State | null>(null),
    [ready, show] = useState(false),
    [message, msg] = useState("");
  const generation = useRef(0);
  function exit() {
    generation.current++;
    set(null);
    msg("");
    location.hash = "";
  }
  async function load() {
    const id = ++generation.current;
    const state = await api<State>("state");
    if (generation.current === id) set(state);
  }
  useEffect(() => {
    window.addEventListener("expired", exit);
    api<{ authenticated: boolean }>("session")
      .then((s) => (s.authenticated ? load() : undefined))
      .catch((e) => msg(e.message === "Please sign in" ? "" : e.message))
      .finally(() => show(true));
    return () => window.removeEventListener("expired", exit);
  }, []);
  useEffect(() => {
    if (!data) return;
    const timer = window.setTimeout(
      exit,
      Math.max(1, new Date(data.expires).getTime() - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [data]);
  if (!ready)
    return (
      <div className="skeleton">
        <div />
        <div />
        <div />
      </div>
    );
  return data ? (
    <Shell data={data} load={load} exit={exit} />
  ) : (
    <Login load={load} initial={message} />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
