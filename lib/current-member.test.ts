import assert from "node:assert/strict";
import test from "node:test";
import { selectCurrentMemberRow } from "@/lib/current-member";

const elliott = { id: "member-elliott", department_id: "dept-elliott" };
const redOak = { id: "member-red-oak", department_id: "dept-red-oak" };

test("selects the exact department stored in the active-department cookie", () => {
  assert.equal(selectCurrentMemberRow([elliott, redOak], "dept-red-oak"), redOak);
});

test("uses the unique administrator department when a stale cookie is present", () => {
  const firefighter = { id: "member-cedar", department_id: "dept-cedar", role: "Firefighter" };
  const administrator = { ...elliott, role: "Administrator" };
  assert.equal(selectCurrentMemberRow([firefighter, administrator], "dept-lewis"), administrator);
});

test("uses the unique administrator department when there is no saved selection", () => {
  const firefighter = { id: "member-cedar", department_id: "dept-cedar", role: "Firefighter" };
  const administrator = { ...elliott, role: "Administrator" };
  assert.equal(selectCurrentMemberRow([firefighter, administrator], ""), administrator);
});

test("does not guess between multiple administrator departments", () => {
  const firstAdmin = { ...elliott, role: "Administrator" };
  const secondAdmin = { ...redOak, role: "Administrator" };
  assert.equal(selectCurrentMemberRow([firstAdmin, secondAdmin], "dept-lewis"), null);
});

test("automatically selects the only membership when there is no saved selection", () => {
  assert.equal(selectCurrentMemberRow([elliott], ""), elliott);
});

test("recovers a single-department login when a previous account left a stale cookie", () => {
  assert.equal(selectCurrentMemberRow([redOak], "dept-elliott"), redOak);
});

test("does not recover a stale cookie when multiple memberships have no unique administrator", () => {
  assert.equal(selectCurrentMemberRow([elliott, redOak], "dept-lewis"), null);
});

test("returns no member when the account has no active memberships", () => {
  assert.equal(selectCurrentMemberRow([], "dept-elliott"), null);
});
