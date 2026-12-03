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
    const origin = request.headers.get("origin");

    // Reject cross-origin browser requests before changing tenant context.
    if (origin) {
      let originUrl: URL;
      try {
        originUrl = new URL(origin);
      } catch {
        return jsonResponse({ ok: false, error: "Invalid request origin." }, 403);
      }

      if (originUrl.origin !== requestUrl.origin) {
        return jsonResponse({ ok: false, error: "Cross-origin department switching is not allowed." }, 403);
      }
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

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

    // Only an active member row tied to this authenticated user can select
    // the department. Never authorize by a client-supplied id or email match.
    const { data: membershipRows, error: membershipError } = await supabase
      .from("members")
      .select("department_id")
      .eq("auth_user_id", authUserId)
      .eq("active", true);

    if (membershipError) {
      return jsonResponse({ ok: false, error: "Unable to verify department membership." }, 400);
    }

    const isAllowed = (membershipRows ?? []).some(
      (row) => row?.department_id === requestedDepartmentId,
    );

    if (!isAllowed) {
      return jsonResponse({ ok: false, error: "You are not an active member of that department." }, 403);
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
  } catch {
    return jsonResponse({ ok: false, error: "Unable to switch department." }, 400);
  }
}
