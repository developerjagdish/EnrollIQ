import { useState, FormEvent } from "react";
import { KeyRound, Save } from "lucide-react";
import { api, useApp, count } from "./data";
import { Heading, Field, Input, Panel, Options, Pairs } from "./ui";
export function Settings() {
  const { d, refresh, notify, signout } = useApp();
  const owner = d.me.role === "Lead";
  const a = d.ai,
    p = d.profile;
  const [busy, set] = useState(false),
    [error, msg] = useState("");
  const [connection, status] = useState("");
  async function check() {
    set(true);
    try {
      status((await api<{ message: string }>("ai/connection", {})).message);
    } catch (ex) {
      status((ex as Error).message);
    } finally {
      set(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>, password = false) {
    e.preventDefault();
    set(true);
    msg("");
    const f = new FormData(e.currentTarget);
    try {
      if (password) {
        await api("password", Object.fromEntries(f), "PUT");
        signout();
      } else {
        await api(
          "settings",
          {
            ...Object.fromEntries(f),
            currency: f.get("currency") || p.currency,
            budget: Math.round(Number(f.get("budget")) * 100),
            batch: Number(f.get("batch")),
          },
          "PUT",
        );
        await refresh();
        notify("Settings updated");
      }
    } catch (ex) {
      msg((ex as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <>
      <Heading
        title="Settings"
        desc={
          owner
            ? "College, administrator and AI spending controls."
            : "Your account and password."
        }
      />
      {error && (
        <div className="error mb-4" role="alert">
          {error}
        </div>
      )}
      <div className="split items-start">
        {!owner && (
          <Panel title="Your account">
            <Pairs
              items={[
                ["Name", p.name],
                ["Email", p.email],
                ["Role", d.me.role],
                ["College", p.college],
                ["Academic year", p.year],
              ]}
            />
          </Panel>
        )}
        {owner && (
          <form onSubmit={submit} className="space-y-5">
            <Panel title="College and administrator">
              <div className="form">
                <Input
                  full
                  name="college"
                  label="College name"
                  required
                  defaultValue={p.college}
                />
                <Input
                  full
                  name="logo"
                  type="url"
                  label="Logo URL · HTTPS"
                  defaultValue={p.logo}
                />
                <Input
                  name="year"
                  label="Academic year label"
                  required
                  defaultValue={p.year}
                />
                <Field label="Currency">
                  <select
                    defaultValue={p.currency}
                    name="currency"
                    disabled={!!d.courses.length}
                  >
                    <Options list={["INR", "USD", "EUR", "GBP"]} />
                  </select>
                </Field>
                <p className="full">
                  Set currency before adding courses. Changing the year label
                  does not filter the ledger.
                </p>
                <Input
                  name="name"
                  label="Display name"
                  required
                  defaultValue={p.name}
                />
                <Input
                  name="email"
                  label="Login email"
                  type="email"
                  required
                  defaultValue={p.email}
                />
              </div>
            </Panel>
            <Panel title="AI controls">
              <div className="form">
                <Input
                  name="budget"
                  type="number"
                  min={0}
                  max={10}
                  step="0.01"
                  required
                  label="Budget in USD"
                  defaultValue={a.budget / 100}
                />
                <Input
                  name="batch"
                  type="number"
                  min={1}
                  max={10}
                  required
                  label="Students per call"
                  defaultValue={a.batch}
                />
                <p className="full">
                  Up to $10 in each ledger. A zero budget blocks generation.
                  Estimates use configured model prices and include unresolved
                  requests.
                </p>
                <button className="primary" disabled={busy}>
                  <Save />
                  Save settings
                </button>
              </div>
            </Panel>
          </form>
        )}
        <div className="space-y-5">
          {owner && (
            <Panel
              title="Mistral usage"
              action={<span className="tag purple">{a.ledger}</span>}
            >
              <Pairs
                items={[
                  ["Model", a.model],
                  [
                    "Configuration",
                    a.configured ? "Key and prices set" : "Incomplete",
                  ],
                  ["Requests", count(a.requests)],
                  [
                    "Tokens in / out",
                    count(a.inputs) + " / " + count(a.outputs),
                  ],
                  ["Estimated", "$" + (a.micros / 1e6).toFixed(4)],
                  [
                    "Remaining",
                    "$" +
                      Math.max(0, a.budget / 100 - a.micros / 1e6).toFixed(4),
                  ],
                ]}
              />
              <progress
                max={a.budget || 1}
                value={Math.min(a.budget, a.micros / 10000)}
              />
              <p className="mt-3">
                Set model, key, prices and active ledger in server environment
                variables. Check access without generating text.
              </p>
              <button
                type="button"
                className="mt-3"
                onClick={check}
                disabled={busy}
              >
                Check connection
              </button>
              <p role="status">{connection}</p>
            </Panel>
          )}
          <Panel title="Change password">
            <form onSubmit={(e) => submit(e, true)} className="space-y-4">
              <Input
                name="current"
                label="Current password"
                type="password"
                autoComplete="current-password"
                required
              />
              <Input
                name="new"
                label="New password · 12+ characters"
                type="password"
                minLength={12}
                maxLength={256}
                autoComplete="new-password"
                required
              />
              <button disabled={busy}>
                <KeyRound />
                Change and sign out
              </button>
            </form>
          </Panel>
        </div>
      </div>
    </>
  );
}
