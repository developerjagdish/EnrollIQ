import type { State } from "./data";
type Group = { name: string; registrations: number; net: number; paid: number };
export function summarize(
  d: State,
  { from = "", until = "", dept = "", course = "" } = {},
) {
  const people = new Map(d.students.map((s) => [s.id, s.department]));
  const courses = new Map(d.courses.map((c) => [c.id, c.name]));
  const amounts = new Map<number, number>();
  for (const p of d.payments)
    amounts.set(
      p.enrollment_id,
      (amounts.get(p.enrollment_id) || 0) + p.amount,
    );
  const groups = new Map<number, Group>(),
    ids = new Set<number>();
  let net = 0,
    paid = 0;
  for (const e of d.enrollments) {
    const name = courses.get(e.course_id)!;
    if (
      !e.live ||
      e.date_joined < from ||
      (until && e.date_joined > until) ||
      (dept && people.get(e.student_id) !== dept) ||
      (course && name !== course)
    )
      continue;
    const row = groups.get(e.course_id) || {
      name,
      registrations: 0,
      net: 0,
      paid: 0,
    };
    row.registrations++;
    const amount = amounts.get(e.id) || 0;
    row.paid += amount;
    paid += amount;
    row.net += e.fee - e.discount;
    net += e.fee - e.discount;
    ids.add(e.student_id);
    groups.set(e.course_id, row);
  }
  return {
    students: ids.size,
    net,
    paid,
    groups: [...groups.values()].sort(
      (a, b) => b.registrations - a.registrations,
    ),
  };
}
