import { test } from "node:test";
import assert from "node:assert/strict";
import { band, derive, match } from "../src/data.ts";

test("priority thresholds distinguish unknown and low", () => {
  assert.deepEqual([null, 0, 49, 50, 79, 80, 89, 90, 100].map(band), [
    "Unknown",
    "Low",
    "Low",
    "Medium",
    "Medium",
    "High",
    "High",
    "Very high",
    "Very high",
  ]);
});
test("roster searches ignore case and outer spaces", () => {
  assert.ok(match(" aLiCe ", "ST01", "Alice"));
  assert.equal(match("Bob", "ST01", "Alice"), false);
});
const data = {
  profile: { currency: "INR" },
  students: [
    { id: 1, consent: true },
    { id: 2, consent: false },
  ],
  courses: [{ id: 3 }, { id: 5 }],
  enrollments: [
    {
      id: 1,
      student_id: 1,
      course_id: 3,
      fee: 30000,
      discount: 1000,
      live: true,
      status: "Completed",
    },
    { id: 2, student_id: 1, course_id: 5, fee: 12000, discount: 0, live: true },
    { id: 3, student_id: 2, course_id: 3, fee: 2000, discount: 0, live: null },
  ],
  payments: [
    { enrollment_id: 1, amount: 15000 },
    { enrollment_id: 1, amount: 14000 },
    { enrollment_id: 2, amount: 5000 },
  ],
  enquiries: [
    {
      student_id: 1,
      course_id: 3,
      status: "Not interested",
      follow_up: "2026-01-01",
    },
    { student_id: 1, course_id: 5, status: "New", follow_up: "2026-01-03" },
    { student_id: 2, course_id: 3, status: "New", follow_up: "2026-01-04" },
  ],
  recommendations: [{ score: 12 }, { score: null }, { score: 90 }],
};
test("deduplicate learners but keep course registrations and installments", () => {
  const x = derive(data);
  assert.equal(x.enrolled.size, 1);
  assert.equal(x.live.length, 2);
  assert.equal(x.seats(3), 1);
  assert.equal(x.received, 34000);
  assert.equal(x.outstanding, 7000);
  assert.deepEqual(data.enrollments.map(x.status), [
    "Paid",
    "Partial",
    "Cancelled",
  ]);
});
test("consent, declined courses, ranking and follow-ups", () => {
  const x = derive(data);
  assert.equal(x.follow.length, 1);
  assert.equal(x.allowed(x.student(1), x.course(3)), false);
  assert.equal(x.allowed(x.student(2), x.course(5)), false);
  assert.deepEqual(
    x.ranked.map((r) => r.score),
    [90, 12, null],
  );
});
