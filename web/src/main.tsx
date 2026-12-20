import { createRoot } from "react-dom/client";
import { useState, useEffect, useMemo, useRef, FormEvent } from "react";
import {
  ClipboardList,
  FileChartColumn,
  UsersRound,
  History,
  LockKeyhole,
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
  bindAccount,
  WorkModal,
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
import { Team, Tasks, Activity, WorkDialog, Reports } from "./Workspace";
import "./college.css";

const pages = {
  Dashboard,
  Tasks,
  Students,
  Courses,
  Enquiries,
  Enrollments,
  Reports,
  "AI Intelligence": Intelligence,
  Team,
  Activity,
  Settings,
};
const icons = {
  Dashboard: LayoutDashboard,
  Tasks: ClipboardList,
  Students: Users,
  Courses: BookOpen,
  Enquiries: MessagesSquare,
  Enrollments: GraduationCap,
  Reports: FileChartColumn,
  "AI Intelligence": Sparkles,
  Team: UsersRound,
  Activity: History,
  Settings: Cog,
};
const rules: Partial<Record<View, string>> = {
  Team: "team",
  Activity: "audit",
  Students: "records",
  Enquiries: "records",
  "AI Intelligence": "ai",
};
const views = Object.keys(pages) as View[];
const route = () =>
  views.find(
    (v) => v.toLowerCase().replace(" ", "-") === location.hash.slice(1),
  ) || "Dashboard";
function CollegeLogo({ logo }: { logo: string }) {
  const [broken, fail] = useState("");
  return logo && logo !== broken ? (
    <img
      src={logo}
      referrerPolicy="no-referrer"
      alt=""
      onError={() => fail(logo)}
    />
  ) : (
    <GraduationCap />
  );
}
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
  temporary,
  finish,
}: {
  temporary: boolean;
  finish: (value: boolean) => void;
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
      const form = Object.fromEntries(new FormData(e.currentTarget));
      if (temporary) {
        await api("password", form, "PUT");
        finish(false);
        return;
      }
      const result = await api<{ must_change: boolean }>("login", form);
      if (result.must_change) {
        finish(true);
        return;
      }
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
          <span>College admissions</span>
        </section>
        <form onSubmit={submit}>
          <h1>{temporary ? "Set your password" : "Staff sign-in"}</h1>
          {temporary ? (
            <>
              <p>Choose a personal password, then sign in again.</p>
              <Input
                name="current"
                label="Temporary password"
                type="password"
                autoComplete="current-password"
                required
              />
              <Input
                name="new"
                label="New password · 12+ characters"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={256}
                required
              />
            </>
          ) : (
            <>
              <p>Access your college’s admissions workspace.</p>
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
            </>
          )}
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : temporary ? "Save password" : "Sign in"}
            <ArrowRight />
          </button>
          {temporary ? (
            <button
              type="button"
              className="link"
              onClick={() =>
                api("logout", {})
                  .then(() => finish(false))
                  .catch((e) => err(e.message))
              }
            >
              Cancel
            </button>
          ) : (
            <small className="lockhint">
              <LockKeyhole /> Access for authorized staff only
            </small>
          )}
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
  const searchBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault();
        searchBox.current?.focus();
        searchBox.current?.select();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const tasks = d.tasks.filter(
    (t) => t.assignee === d.me.id && t.due <= d.today && t.status !== "Done",
  );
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
          ref={searchBox}
          aria-keyshortcuts="Control+k Meta+k"
          placeholder="Search students, courses…"
          aria-label="Search students and courses"
          value={query}
          onChange={(e) => {
            set(e.target.value);
            show(false);
          }}
        />
        {!query && <kbd>Ctrl K</kbd>}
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
        {!!(due.length + tasks.length) && <i />}
      </button>
      {alerts && (
        <div className="dropdown alerts">
          <b>{tasks.length} tasks due</b>
          {tasks.slice(0, 4).map((t) => (
            <button
              key={t.id}
              onClick={() => {
                show(false);
                open({ type: "task", item: t });
              }}
            >
              {t.title} · {t.due}
            </button>
          ))}
          {d.me.role !== "Finance" && <b>{due.length} follow-ups due</b>}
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
      {d.me.rights.includes("ai") && (
        <button
          className="ask"
          aria-label="Ask EnrollIQ"
          onClick={() => open({ type: "assistant" })}
        >
          <Sparkles /> <span>Ask EnrollIQ</span>
        </button>
      )}
      <span className="datechip" title={d.profile.year}>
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
  const [requested, view] = useState<View>(route),
    [modal, open] = useState<Modal | null>(null),
    [mobile, toggle] = useState(false),
    [toast, notify] = useState(""),
    [selected, select] = useState<number[]>([]);
  const permitted = (page: View) =>
    !rules[page] || data.me.rights.includes(rules[page]!);
  const v = permitted(requested) ? requested : "Dashboard";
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
  useEffect(() => {
    document.title = [v, p.college, "EnrollIQ"].join(" · ");
    return () => {
      document.title = "EnrollIQ · Certificate programs";
    };
  }, [p.college, v]);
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
          <CollegeLogo logo={p.logo} />
          <span>
            {p.college}
            <small>Certificate programs</small>
          </span>
        </div>
        <nav>
          {views.filter(permitted).map((page) => {
            const Icon = icons[page];
            const group = (
              {
                Dashboard: "Workspace",
                Courses: "Programs",
                Reports: "Analysis",
                Team: "Administration",
              } as Partial<Record<View, string>>
            )[page];
            return (
              <div key={page}>
                {group && <small>{group}</small>}
                <button
                  className={page === v ? "active" : ""}
                  aria-current={page === v ? "page" : undefined}
                  onClick={() => go(page)}
                >
                  <Icon />
                  {page}
                  {page === "Tasks" && (
                    <span className="tasknumber" aria-hidden>
                      {
                        data.tasks.filter(
                          (t) =>
                            t.status !== "Done" && t.assignee === data.me.id,
                        ).length
                      }
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="spacer" />
        {data.me.role === "Lead" && (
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
        )}
        <div className="admin">
          <div className="avatar">{p.name.slice(0, 1)}</div>
          <div>
            {p.name}
            <small>
              {data.me.role === "Lead" ? "Lead administrator" : data.me.role}
            </small>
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
        (["task", "member", "reset", "revoke"].includes(modal.type) ? (
          <WorkDialog m={modal as WorkModal} />
        ) : aiModal ? (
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
  const [temporary, force] = useState(false);
  const generation = useRef(0);
  function exit() {
    generation.current++;
    bindAccount();
    force(false);
    set(null);
    msg("");
    location.hash = "";
  }
  async function load() {
    const id = ++generation.current;
    const state = await api<State>("state");
    if (generation.current === id) {
      bindAccount(state.me.id);
      set(state);
    }
  }
  useEffect(() => {
    window.addEventListener("expired", exit);
    api<{ authenticated: boolean; must_change?: boolean }>("session")
      .then((s) =>
        s.must_change ? force(true) : s.authenticated ? load() : undefined,
      )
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
    let active = true;
    const checkSession = async () => {
      if (document.hidden) return;
      const current = generation.current;
      const updates = await api<Pick<State, "team" | "me" | "tasks">>(
        "work",
      ).catch(() => null);
      if (
        active &&
        updates &&
        current === generation.current &&
        updates.me.id === data.me.id
      )
        set((old) => (old ? { ...old, ...updates } : old));
    };
    const poll = window.setInterval(checkSession, 30000);
    document.addEventListener("visibilitychange", checkSession);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", checkSession);
    };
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
    <Login
      key={String(temporary)}
      load={load}
      initial={message}
      temporary={temporary}
      finish={(value) => {
        force(value);
        msg("");
      }}
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
