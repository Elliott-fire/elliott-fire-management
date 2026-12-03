import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const COOKIE_NAME = "redline_active_department_id";

async function getAuthenticatedMemberships() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user?.id) {
    return { error: "Not authenticated.", status: 401 as const, memberships: [] };
  }

  const { data: memberRows, error: memberError } = await supabase
    .from("members")
    .select("department_id, role")
    .eq("auth_user_id", user.id)
    .eq("active", true);

  if (memberError) {
    return { error: "Unable to verify department memberships.", status: 500 as const, memberships: [] };
  }

  const ids = Array.from(new Set((memberRows ?? [])
    .map((row) => typeof row.department_id === "string" ? row.department_id : "")
    .filter(Boolean)));

  if (ids.length === 0) {
    return { error: "No active department membership was found.", status: 403 as const, memberships: [] };
  }

  const { data: departments, error: departmentError } = await supabase
    .from("departments")
    .select("id, name")
    .in("id", ids)
    .order("name", { ascending: true });

  if (departmentError) {
    return { error: "Unable to load department names.", status: 500 as const, memberships: [] };
  }

  return {
    error: null,
    status: 200 as const,
    memberships: (departments ?? [])
      .filter((row) => typeof row.id === "string" && typeof row.name === "string")
      .map((row) => ({
        ...row,
        role: (memberRows ?? []).find((member) => member.department_id === row.id)?.role ?? null,
      })),
  };
}

export async function GET() {
  const result = await getAuthenticatedMemberships();
  if (result.error) return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, departments: result.memberships });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const departmentId = typeof body?.departmentId === "string" ? body.departmentId : "";
  if (!departmentId) {
    return NextResponse.json({ ok: false, error: "Choose a department." }, { status: 400 });
  }

  const result = await getAuthenticatedMemberships();
  if (result.error) return NextResponse.json({ ok: false, error: result.error }, { status: result.status });

  const selected = result.memberships.find((department) => department.id === departmentId);
  if (!selected) {
    return NextResponse.json({ ok: false, error: "You do not have access to that department." }, { status: 403 });
  }

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, departmentId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return NextResponse.json({ ok: true, department: selected });
}
