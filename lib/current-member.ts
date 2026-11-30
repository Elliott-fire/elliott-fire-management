import { createSupabaseServerClient } from "@/lib/supabase-server";
import { cookies } from "next/headers";

type CurrentMemberRole = "firefighter" | "officer" | "administrator";

export type CurrentMember = {
  id: string;
  departmentId: string | null;
  name: string;
  role: CurrentMemberRole;
};

function normalizeRole(value: unknown): CurrentMemberRole {
  if (typeof value !== "string") return "firefighter";
  const normalized = value.trim().toLowerCase();
  if (normalized === "administrator") return "administrator";
  if (normalized === "officer") return "officer";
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
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  const authUserId = typeof user.id === "string" ? user.id : "";
  const email = user.email?.trim() ?? "";
  if (!authUserId) return null;

  // The authenticated user ID is the identity authority. Do not fall back to
  // an email match when an auth-linked membership lookup returns no rows:
  // that could bind this session to a different member record.
  const { data, error } = await supabase
    .from("members")
    .select("id, department_id, first_name, last_name, role")
    .eq("auth_user_id", authUserId)
    .eq("active", true)
    .order("department_id", { ascending: true });

  if (error) return null;

  const rows = (data ?? []) as Record<string, unknown>[];
  if (rows.length === 0) return null;

  let selectedRow: Record<string, unknown> | undefined;

  if (activeDepartmentId) {
    // A stale, forged, or no-longer-authorized department cookie must fail
    // closed. Never silently fall back to another department.
    selectedRow = rows.find(
      (row) =>
        typeof row.department_id === "string" &&
        row.department_id === activeDepartmentId,
    );
    if (!selectedRow) return null;
  } else {
    // A single membership is unambiguous. Multi-department users must
    // explicitly choose one before any department-scoped context is issued.
    if (rows.length !== 1) return null;
    selectedRow = rows[0];
  }

  const firstName =
    typeof selectedRow.first_name === "string" ? selectedRow.first_name.trim() : "";
  const lastName =
    typeof selectedRow.last_name === "string" ? selectedRow.last_name.trim() : "";
  const fullName = `${firstName} ${lastName}`.trim();

  return {
    id: typeof selectedRow.id === "string" ? selectedRow.id : "",
    departmentId:
      typeof selectedRow.department_id === "string"
        ? selectedRow.department_id
        : null,
    name: fullName || email,
    role: normalizeRole(selectedRow.role),
  };
}
