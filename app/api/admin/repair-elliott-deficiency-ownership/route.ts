import { NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ELLIOTT_FIRE_DEPARTMENT_ID = "339028ba-a3d9-4f16-9ee4-80be662fb9ee";

// One-time, tightly scoped repair for the four existing orphaned records.
// The linked asset IDs and owning department were verified against Production.
const REPAIRS = [
  { id: "DEF-2026-0127", assetTable: "rope_items", assetId: "cbb342ea-b93b-4322-83e1-65225789e02e", assetColumn: "rope_item_id" },
  { id: "DEF-2026-0131", assetTable: "fire_extinguishers", assetId: "9130305d-f729-4b0f-8217-f9789aeb0a6f", assetColumn: "fire_extinguisher_id" },
  { id: "DEF-2026-0133", assetTable: "misc_fire_equipment", assetId: "5009e6f6-5ba5-4b6d-bd6b-bf44a4b1a443", assetColumn: "misc_fire_equipment_id" },
  { id: "DEF-2026-0155", assetTable: "rope_items", assetId: "1bc1c2ff-539c-4226-8020-08ba427c8fdd", assetColumn: "rope_item_id" },
] as const;

export async function POST(request: Request) {
  try {
    // Require a same-origin browser request to prevent cross-site form submission.
    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const sessionClient = await createSupabaseServerClient();
    const member = await getCurrentMember(sessionClient);

    if (!member || member.role !== "administrator" || member.departmentId !== ELLIOTT_FIRE_DEPARTMENT_ID) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { data: activeMember } = await sessionClient
      .from("members")
      .select("id")
      .eq("id", member.id)
      .eq("department_id", ELLIOTT_FIRE_DEPARTMENT_ID)
      .eq("active", true)
      .maybeSingle();

    if (!activeMember) return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });

    const admin = createSupabaseAdminClient();

    // Preflight every record and linked asset before making any changes.
    for (const repair of REPAIRS) {
      const { data: deficiency, error: deficiencyError } = await admin
        .from("deficiencies")
        .select(`id, department_id, ${repair.assetColumn}`)
        .eq("id", repair.id)
        .maybeSingle();

      if (deficiencyError || !deficiency) {
        return NextResponse.json({ ok: false, error: `Unable to verify ${repair.id}.` }, { status: 409 });
      }

      const linkedAssetId = deficiency[repair.assetColumn];
      if ((deficiency.department_id !== null && deficiency.department_id !== ELLIOTT_FIRE_DEPARTMENT_ID) || linkedAssetId !== repair.assetId) {
        return NextResponse.json({ ok: false, error: `Ownership verification failed for ${repair.id}; no changes made.` }, { status: 409 });
      }

      const { data: asset, error: assetError } = await admin
        .from(repair.assetTable)
        .select("id, department_id")
        .eq("id", repair.assetId)
        .maybeSingle();

      if (assetError || !asset || asset.department_id !== ELLIOTT_FIRE_DEPARTMENT_ID) {
        return NextResponse.json({ ok: false, error: `Linked equipment verification failed for ${repair.id}; no changes made.` }, { status: 409 });
      }
    }

    const updated: string[] = [];
    const alreadyRepaired: string[] = [];

    for (const repair of REPAIRS) {
      const { data: current, error: readError } = await admin
        .from("deficiencies")
        .select("id, department_id")
        .eq("id", repair.id)
        .single();

      if (readError || !current) {
        return NextResponse.json({ ok: false, error: `Unable to recheck ${repair.id}; retry safely.`, updated, alreadyRepaired }, { status: 500 });
      }

      if (current.department_id === ELLIOTT_FIRE_DEPARTMENT_ID) {
        alreadyRepaired.push(repair.id);
        continue;
      }

      const { data: changed, error: updateError } = await admin
        .from("deficiencies")
        .update({ department_id: ELLIOTT_FIRE_DEPARTMENT_ID })
        .eq("id", repair.id)
        .is("department_id", null)
        .select("id")
        .maybeSingle();

      if (updateError || !changed) {
        return NextResponse.json({ ok: false, error: `Repair stopped at ${repair.id}; retry safely.`, updated, alreadyRepaired }, { status: 500 });
      }

      updated.push(repair.id);
    }

    return NextResponse.json({ ok: true, department: "Elliott Fire Department", updated, alreadyRepaired });
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to complete the controlled repair." }, { status: 500 });
  }
}
