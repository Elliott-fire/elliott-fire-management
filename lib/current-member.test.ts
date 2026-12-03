import assert from "node:assert/strict";
import test from "node:test";
import { selectCurrentMemberRow } from "@/lib/current-member";

const elliott = { id: "member-elliott", department_id: "dept-elliott" };
const redOak = { id: "member-red-oak", department_id: "dept-red-oak" };

test("selects the exact department stored in the active-department cookie", () => {
  assert.equal(selectCurrentMemberRow([elliott, redOak], "dept-red-oak"), redOak);
});

test("does not fall back to another department for a stale or unauthorized cookie", () => {
  assert.equal(selectCurrentMemberRow([elliott, redOak], "dept-lewis"), null);
});

test("does not guess a department for a multi-department account with no selection", () => {
  assert.equal(selectCurrentMemberRow([elliott, redOak], ""), null);
});

test("automatically selects the only membership when there is no saved selection", () => {
  assert.equal(selectCurrentMemberRow([elliott], ""), elliott);
});

test("recovers a single-department login when a previous account left a stale cookie", () => {
  assert.equal(selectCurrentMemberRow([redOak], "dept-elliott"), redOak);
});

test("does not recover a stale cookie by guessing between multiple memberships", () => {
  assert.equal(selectCurrentMemberRow([elliott, redOak], "dept-lewis"), null);
});

test("returns no member when the account has no active memberships", () => {
  assert.equal(selectCurrentMemberRow([], "dept-elliott"), null);
});
