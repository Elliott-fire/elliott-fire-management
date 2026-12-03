import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const migration = (name: string) =>
  readFileSync(join(process.cwd(), "supabase", "migrations", name), "utf8");

const core = migration("20261202090000_harden_training_tenant_isolation.sql");
const children = migration("20261202091000_harden_training_child_record_scope.sql");
const mutations = migration("20261202092000_remove_training_email_authorization_fallbacks.sql");
const configuration = migration("20261202093000_harden_training_configuration_reads.sql");
const securityDefiners = migration("20261202094000_harden_training_security_definer_reads.sql");

test("training tenant migrations do not authorize by email", () => {
  for (const sql of [core, children, mutations, configuration, securityDefiners]) {
    assert.doesNotMatch(sql, /auth\.email\s*\(/i);
  }
});

test("outside training submission RPC requires an exact active authenticated membership", () => {
  assert.match(core, /if auth\.uid\(\) is null then[\s\S]*?Authenticated user is required/i);
  assert.match(core, /m\.department_id = p_department_id[\s\S]*?m\.active is true[\s\S]*?m\.auth_user_id = auth\.uid\(\)/i);
  assert.match(core, /c\.id = p_category_id[\s\S]*?c\.department_id = p_department_id[\s\S]*?c\.active is true/i);
  assert.match(core, /m\.id = pid[\s\S]*?m\.department_id = p_department_id[\s\S]*?m\.active is true/i);
});

test("legacy outside-training RPC overload is removed and anonymous execution is revoked", () => {
  assert.match(core, /drop function if exists public\.create_outside_training_submission\([\s\S]*?uuid\[\]\s*\);/i);
  assert.match(core, /revoke all on function public\.create_outside_training_submission\([\s\S]*?\) from public, anon/i);
  assert.match(core, /grant execute on function public\.create_outside_training_submission\([\s\S]*?\) to authenticated/i);
});

test("training roster and outside-submission SECURITY DEFINER reads are tenant scoped", () => {
  assert.match(securityDefiners, /get_active_department_training_members[\s\S]*?requester\.department_id = p_department_id[\s\S]*?requester\.auth_user_id = auth\.uid\(\)[\s\S]*?requester\.active is true/i);
  assert.match(securityDefiners, /get_member_training_outside_submissions[\s\S]*?target\.department_id = p_department_id[\s\S]*?requester\.department_id = p_department_id[\s\S]*?requester\.auth_user_id = auth\.uid\(\)[\s\S]*?requester\.active is true/i);
  assert.match(securityDefiners, /member_has_app_permission\(p_department_id, 'training_management'\)/i);
  assert.match(securityDefiners, /member_has_app_permission\(p_department_id, 'training_review'\)/i);
});

test("training configuration reads require an active linked member in the same department", () => {
  for (const table of ["training_categories", "training_facilities", "training_requirements"]) {
    const policy = new RegExp(
      `create policy ${table}_select_[a-z_]+[\\s\\S]*?m\\.department_id = ${table}\\.department_id[\\s\\S]*?m\\.auth_user_id = auth\\.uid\\(\\)[\\s\\S]*?m\\.active is true`,
      "i",
    );
    assert.match(configuration, policy);
  }
});
