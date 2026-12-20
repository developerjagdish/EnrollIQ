import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../src/report.ts";

const college = {
  students: [
    { id: 1, department: "Science" },
    { id: 2, department: "Maths" },
  ],
  courses: [
    { id: 1, name: "Python" },
    { id: 2, name: "Robotics" },
  ],
  enrollments: [
    {
      id: 11,
      course_id: 1,
      student_id: 1,
      live: true,
      date_joined: "2026-03-01",
      fee: 700,
      discount: 100,
    },
    {
      id: 12,
      course_id: 2,
      student_id: 1,
      live: true,
      date_joined: "2026-03-31",
      fee: 500,
      discount: 0,
    },
    {
      id: 13,
      course_id: 2,
      student_id: 2,
      live: true,
      date_joined: "2026-04-01",
      fee: 500,
      discount: 50,
    },
    {
      id: 14,
      course_id: 2,
      student_id: 2,
      live: false,
      date_joined: "2026-03-15",
      fee: 500,
      discount: 0,
    },
  ],
  payments: [
    { enrollment_id: 11, amount: 300 },
    { enrollment_id: 11, amount: 100 },
    { enrollment_id: 12, amount: 50, date: "2026-05-01" },
    { enrollment_id: 14, amount: 120 },
  ],
};
test("Joined dates are inclusive, count each learner once and include later receipts", () => {
  const report = summarize(college, {
    from: "2026-03-01",
    until: "2026-03-31",
  });
  assert.deepEqual([report.students, report.net, report.paid], [1, 1100, 450]);
  assert.equal(report.groups.length, 2);
});
test("Reports combine department and course and ignore cancelled seats", () => {
  assert.deepEqual(
    summarize(college, { course: "Robotics", dept: "Maths" }).groups,
    [{ name: "Robotics", registrations: 1, paid: 0, net: 450 }],
  );
  assert.equal(
    summarize(college, { course: "Python", dept: "Maths" }).students,
    0,
  );
});
