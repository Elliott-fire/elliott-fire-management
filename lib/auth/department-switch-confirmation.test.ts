import assert from "node:assert/strict";
import test from "node:test";
import { isConfirmedActiveDepartment } from "@/lib/auth/department-switch-confirmation";

test("confirms only the exact department resolved by the server", () => {
  assert.equal(
    isConfirmedActiveDepartment(
      { ok: true, department: { id: "red-oak" } },
      "red-oak",
    ),
    true,
  );
});

test("rejects a successful response for a different department", () => {
  assert.equal(
    isConfirmedActiveDepartment(
      { ok: true, department: { id: "elliott" } },
      "red-oak",
    ),
    false,
  );
});

test("rejects unresolved, malformed, or failed current-member responses", () => {
  assert.equal(isConfirmedActiveDepartment({ ok: true, department: null }, "red-oak"), false);
  assert.equal(isConfirmedActiveDepartment({ ok: false, department: { id: "red-oak" } }, "red-oak"), false);
  assert.equal(isConfirmedActiveDepartment(null, "red-oak"), false);
  assert.equal(isConfirmedActiveDepartment({ ok: true, department: { id: "red-oak" } }, ""), false);
});
