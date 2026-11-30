import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const activeDepartmentCookieName = "redline_active_department_id";

function jsonResponse(payload: unknown, status = 200) {
  return NextResponse.json(payload, { status });
}

function shouldUseSecureCookie(requestUrl: URL) {
  return (
    requestUrl.protocol === "https:" ||
    requestUrl.hostname === "localhost" ||
    requestUrl.hostname === "127.0.0.1"
  );
}

export async function POST(request: Request) {
  try {
    const requestUrl = new URL(request.url);
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    // Department selection must be tied to a verified Supabase auth identity.
    // Email is not a safe substitute for the immutable auth user id.
    const authUserId = typeof user?.id === "string" ? user.id : "";
    if (authError || !authUserId) {
      return jsonResponse({ ok: false, error: "Not authenticated." }, 401);
    }

    const payload = (await request.json().catch(() => ({}))) as { departmentId?: unknown };
    const requestedDepartmentId =
      typeof payload.departmentId === "string" ? payload.departmentId.trim() : "";

    if (!requestedDepartmentId) {
      return jsonResponse({ ok: false, error: "A department is required." }, 400);
    }

    // RLS plus the immutable auth user id determine the memberships available
    // to this session. Never use a client-supplied department id as authority.
    const { data: membershipRows, error: membershipError } = await supabase
      .from("members")
      .select("department_id")
      .eq("auth_user_id", authUserId)
      .eq("active", true);

    if (membershipError) {
      return jsonResponse({ ok: false, error: "Unable to verify department membership." }, 400);
    }

    const allowedDepartmentIds = new Set(
      (membershipRows ?? [])
        .map((row) => (typeof row?.department_id === "string" ? row.department_id : ""))
        .filter((id) => id.length > 0),
    );

    if (!allowedDepartmentIds.has(requestedDepartmentId)) {
      return jsonResponse({ ok: false, error: "You are not a member of that department." }, 403);
    }

    const response = jsonResponse({ ok: true, departmentId: requestedDepartmentId });

    response.cookies.set(activeDepartmentCookieName, requestedDepartmentId, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(requestUrl),
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });

    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to switch department.";
    return jsonResponse({ ok: false, error: message }, 400);
  }
}


export async function DELETE(request: Request) {
  const requestUrl = new URL(request.url);
  const response = jsonResponse({ ok: true });
  response.cookies.set(activeDepartmentCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(requestUrl),
    path: "/",
    maxAge: 0,
  });
  return response;
}
