import * as Dialog from "@radix-ui/react-dialog";
import {
  useState,
  useEffect,
  useRef,
  ReactNode,
  FormEvent,
  InputHTMLAttributes,
} from "react";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Inbox,
  LoaderCircle,
} from "lucide-react";
import { Student, band, useApp, count } from "./data";
export function Panel({
  title,
  action,
  children,
  cls = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <section className={"panel " + cls}>
      <div className="panelhead">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Heading({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children?: ReactNode;
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function Box({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const { open } = useApp();
  return (
    <Dialog.Root open onOpenChange={(v) => !v && open(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={"modal " + (wide ? "wide" : "")}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <div className="modalhead">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close dialog">
              <X />
            </Dialog.Close>
          </div>
          <div className="modalbody">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Field({
  label,
  children,
  full = false,
}: {
  label: string;
  children: ReactNode;
  full?: boolean;
}) {
  return (
    <label className={full ? "full" : ""}>
      {label}
      {children}
    </label>
  );
}
export function Input({
  label,
  full = false,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: string; full?: boolean }) {
  return (
    <Field label={label} full={full}>
      <input {...p} />
    </Field>
  );
}
export function Options({ list }: { list: string[] }) {
  return (
    <>
      {list.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </>
  );
}
export function Filter({
  value,
  set,
  list,
  label,
}: {
  value: string;
  set: (v: string) => void;
  list: string[];
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{label}</option>
      <Options list={list} />
    </select>
  );
}
export function SearchBox({
  value,
  set,
  hint = "Search records",
}: {
  value: string;
  set: (v: string) => void;
  hint?: string;
}) {
  return (
    <div className="search">
      <Search />
      <input
        aria-label={hint}
        placeholder={hint}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
export function Form({
  children,
  submit,
  label = "Save changes",
  danger = false,
}: {
  children: ReactNode;
  submit: (f: FormData) => Promise<void>;
  label?: string;
  danger?: boolean;
}) {
  const [busy, set] = useState(false),
    [error, err] = useState("");
  const { open } = useApp();
  const lock = useRef(false);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    set(true);
    err("");
    try {
      await submit(new FormData(e.currentTarget));
    } catch (ex) {
      err((ex as Error).message);
    } finally {
      lock.current = false;
      set(false);
    }
  }
  return (
    <form onSubmit={send} className="form">
      {children}
      {error && (
        <div role="alert" className="error full">
          {error}
        </div>
      )}
      <div className="actions full justify-end">
        <button type="button" disabled={busy} onClick={() => open(null)}>
          Cancel
        </button>
        <button className={danger ? "danger" : "primary"} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : null}
          {label}
        </button>
      </div>
    </form>
  );
}
export function Tag({
  value,
  priority,
}: {
  value: string;
  priority?: boolean;
}) {
  const color = [
    "Paid",
    "Enrolled",
    "Active",
    "Completed",
    "Interested",
    "Signed in",
    ...(priority ? [] : ["High"]),
    "Very high",
    "Open",
  ].includes(value)
    ? "green"
    : [
          "Partial",
          "Setup pending",
          "High",
          "Pending",
          "Follow-up later",
          "Medium",
          "Upcoming",
        ].includes(value)
      ? "amber"
      : [
            "Setup expired",
            "Urgent",
            "Suspended",
            "Overdue",
            "Cancelled",
            "Not interested",
          ].includes(value)
        ? "red"
        : ["Contacted", "New"].includes(value)
          ? "purple"
          : "gray";
  return <span className={"tag " + color}>{value}</span>;
}
export function Score({ v }: { v: number | null }) {
  return (
    <div className="flex gap-2 items-center">
      <b>{v ?? "—"}</b>
      <Tag value={band(v)} />
    </div>
  );
}
export function Person({ s }: { s: Student }) {
  const { open } = useApp();
  return (
    <button
      className="person"
      type="button"
      onClick={() => open({ type: "profile", item: s })}
    >
      <span className={"avatar a" + (s.id % 4)}>
        {s.name
          .split(" ")
          .slice(0, 2)
          .map((v) => v[0])
          .join("")}
      </span>
      <span>
        {s.name}
        <small>{s.code}</small>
      </span>
    </button>
  );
}
type Column<T> = [
  ReactNode,
  (row: T) => ReactNode,
  ((row: T) => string | number)?,
];
export function Grid<T>({
  rows,
  cols,
  size = 10,
  empty = "No matching records",
  reset = "",
}: {
  rows: T[];
  cols: Column<T>[];
  size?: number;
  empty?: string;
  reset?: string;
}) {
  const [p, set] = useState(0),
    [sort, order] = useState({ i: -1, dir: 1 });
  useEffect(() => set(0), [reset]);
  const key = cols[sort.i]?.[2];
  const data = key
    ? [...rows].sort((a, b) => {
        const av = key(a),
          bv = key(b);
        return (
          sort.dir *
          (typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av).localeCompare(String(bv)))
        );
      })
    : rows;
  const page = Math.min(p, Math.max(0, Math.ceil(data.length / size) - 1));
  return (
    <div className="data">
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map(([label, , get], i) => (
                <th key={i}>
                  {get ? (
                    <button
                      className="sort"
                      onClick={() => {
                        order({ i, dir: sort.i === i ? -sort.dir : 1 });
                        set(0);
                      }}
                    >
                      {label}
                      <ArrowDownUp />
                    </button>
                  ) : (
                    label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.slice(page * size, (page + 1) * size).map((row, j) => (
              <tr key={j}>
                {cols.map(([label, render], i) => (
                  <td
                    data-label={typeof label === "string" ? label : ""}
                    key={i}
                  >
                    <div>{render(row)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.length && (
        <div className="empty">
          <Inbox />
          {empty}
        </div>
      )}
      {data.length > size && (
        <div className="pager">
          <span>
            {page * size + 1}–{Math.min((page + 1) * size, data.length)} of{" "}
            {count(data.length)}
          </span>
          <button
            aria-label="Previous page"
            className="icon"
            disabled={!page}
            onClick={() => set(page - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Next page"
            className="icon"
            disabled={(page + 1) * size >= data.length}
            onClick={() => set(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
export function Pairs({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
