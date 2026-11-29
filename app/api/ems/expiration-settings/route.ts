import { NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/current-member";
import { hasDepartmentPermission } from "@/lib/member-permissions";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function PATCH(request: Request) {
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  const departmentId = member?.departmentId ?? null;

  if (!departmentId) {
    return NextResponse.json({ error: "Your department could not be identified." }, { status: 401 });
  }

  const canManage = await hasDepartmentPermission(
    supabase,
    departmentId,
    member?.role,
    "inventory_management",
  );

  if (!canManage) {
    return NextResponse.json({ error: "You do not have permission to change EMS inventory settings." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "A valid enabled setting is required." }, { status: 400 });
  }

  const { error } = await supabase
    .from("departments")
    .update({ ems_expiration_tracking_enabled: body.enabled })
    .eq("id", departmentId);

  if (error) {
    console.error("[ems-expiration-settings] update failed", error);
    return NextResponse.json({ error: "Unable to save expiration tracking settings." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, enabled: body.enabled });
}
