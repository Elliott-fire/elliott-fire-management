import Link from "next/link";
import EmsInventorySwitch from "@/components/inventory/EmsInventorySwitch";
import EmsExpirationSettings from "@/components/inventory/EmsExpirationSettings";
import { getCurrentMember } from "@/lib/current-member";
import { hasDepartmentPermission } from "@/lib/member-permissions";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default async function EmsExpirationsPage() {
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  const departmentId = member?.departmentId ?? null;

  if (!departmentId) {
    return <div className="rounded-xl border border-white/10 bg-[#242424] p-6 text-sm text-neutral-300">Select a department to manage EMS settings.</div>;
  }

  const [{ data: department }, canManage] = await Promise.all([
    supabase.from("departments").select("name, ems_expiration_tracking_enabled").eq("id", departmentId).maybeSingle(),
    hasDepartmentPermission(supabase, departmentId, member?.role, "inventory_management"),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <EmsInventorySwitch activeView="supplies" />
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-red-500">EMS Inventory Settings</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Expiration Dates</h1>
        <p className="mt-2 text-sm text-neutral-400">{department?.name ?? "Your Department"}</p>
      </div>
      <EmsExpirationSettings
        initialEnabled={department?.ems_expiration_tracking_enabled === true}
        canManage={canManage}
      />
      <Link href="/inventory/ems-supplies" className="inline-flex rounded-lg border border-white/10 bg-[#1b1b1b] px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-[#2e2e2e]">
        Back to EMS Supplies
      </Link>
    </div>
  );
}
