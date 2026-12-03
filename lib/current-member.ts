import { createSupabaseServerClient } from "@/lib/supabase-server";
import { cookies } from "next/headers";

type CurrentMemberRole = "firefighter" | "officer" | "administrator";

export type CurrentMember = {
  id: string;
  departmentId: string | null;
  name: string;
  role: CurrentMemberRole;
};

type MemberRow = Record<string, unknown>;

/**
 * Prefer the exact department saved for this authenticated user. If that
 * selection is absent or stale, use a unique administrator membership as the
 * account's default; never guess between multiple administrator memberships.
 */
export function selectCurrentMemberRow(
  rows: MemberRow[],
  activeDepartmentId: string,
): MemberRow | null {
  if (activeDepartmentId) {
    const selectedRow = rows.find(
      (row) =>
        typeof row.department_id === "string" &&
        row.department_id === activeDepartmentId,
    );

    if (selectedRow) {
      return selectedRow;
    }
  }

  // Prefer a unique administrator department when the browser has no valid
  // selection (for example, after signing out of another department account).
  const administratorRows = rows.filter(
    (row) => typeof row.role === "string" && row.role.trim().toLowerCase() === "administrator",
  );
  if (administratorRows.length === 1) {
    return administratorRows[0];
  }

  // A single membership is always unambiguous. Multiple admin memberships
  // remain fail-closed rather than selecting the wrong tenant.
  return rows.length === 1 ? rows[0] : null;
}

function normalizeRole(value: unknown): CurrentMemberRole {
  if (typeof value !== "string") {
    return "firefighter";
  }

  const normalized = value.trim().toLowerCase();

  if (normalized === "administrator") {
    return "administrator";
  }

  if (normalized === "officer") {
    return "officer";
  }

  return "firefighter";
}

export async function getCurrentMember(
  existingClient?: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<CurrentMember | null> {
  const supabase = existingClient ?? (await createSupabaseServerClient());
  const cookieStore = await cookies();
  const activeDepartmentId = cookieStore.get("redline_active_department_id")?.value ?? "";

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const authUserId = typeof user?.id === "string" ? user.id : "";
  const email = user?.email?.trim() ?? "";

  // Authenticated tenant resolution must be tied to the immutable Supabase
  // user id. Do not fall back to an email match: email is not a tenant key.
  if (authError || !authUserId) {
    return null;
  }

  const { data, error } = await supabase
    .from("members")
    .select("id, department_id, first_name, last_name, role")
    .eq("auth_user_id", authUserId)
    .eq("active", true)
    .order("department_id", { ascending: true });

  if (error) {
    return null;
  }

  const rows = (data as MemberRow[] | null) ?? [];
  const row = selectCurrentMemberRow(rows, activeDepartmentId);

  // Multiple administrator memberships remain fail-closed; the account's
  // unique administrator department is the automatic default when available.
  if (!row) {
    return null;
  }

  const firstName = typeof row.first_name === "string" ? row.first_name.trim() : "";
  const lastName = typeof row.last_name === "string" ? row.last_name.trim() : "";
  const fullName = `${firstName} ${lastName}`.trim();

  return {
    id: typeof row.id === "string" ? row.id : String(row.id ?? ""),
    departmentId:
      typeof row.department_id === "string" ? row.department_id : null,
    name: fullName || email,
    role: normalizeRole(row.role),
  };
}
