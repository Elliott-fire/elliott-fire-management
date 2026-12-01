import { canManagePersonnel } from "@/lib/member-permissions";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const currentMember = await getCurrentMember(supabase);
    if (!currentMember?.departmentId) {
      return jsonResponse({ ok: false, error: "You must be signed in." }, 401);
    }

    const allowed = await canManagePersonnel(supabase, currentMember.departmentId, currentMember.role);
    if (!allowed) {
      return jsonResponse({ ok: false, error: "You are not authorized to manage physical records." }, 403);
    }

    const input = await request.json().catch(() => null) as Record<string, unknown> | null;
    const memberId = typeof input?.memberId === "string" ? input.memberId.trim() : "";
    const physicalDate = typeof input?.physicalDate === "string" ? input.physicalDate.trim() : "";
    const location = typeof input?.location === "string" ? input.location.trim() : "";
    const doctor = typeof input?.doctor === "string" ? input.doctor.trim() : "";

    if (!memberId || !isValidDateOnly(physicalDate) || !location || location.length > 160 || !doctor || doctor.length > 160) {
      return jsonResponse({ ok: false, error: "Enter a valid physical date, location, and doctor." }, 400);
    }

    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id")
      .eq("id", memberId)
      .eq("department_id", currentMember.departmentId)
      .maybeSingle();

    if (memberError || !member) {
      return jsonResponse({ ok: false, error: "The selected member could not be found in your department." }, 404);
    }

    const { error: insertError } = await supabase.from("member_physical_records").insert({
      department_id: currentMember.departmentId,
      member_id: memberId,
      physical_date: physicalDate,
      location,
      doctor,
      created_by: currentMember.id,
    });

    if (insertError) {
      return jsonResponse({ ok: false, error: "Unable to save this physical record." }, 500);
    }

    return jsonResponse({ ok: true }, 201);
  } catch {
    return jsonResponse({ ok: false, error: "Unable to save this physical record." }, 500);
  }
}
