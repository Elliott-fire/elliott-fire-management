import EmsInventorySwitch from "@/components/inventory/EmsInventorySwitch";
import PediatricBagsBrowser from "@/components/inventory/PediatricBagsBrowser";
import DrugBoxPicker from "@/components/inventory/DrugBoxPicker";
import DrugInspectionHistory from "@/components/inventory/DrugInspectionHistory";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getPediatricBagsForDepartment, getPediatricInspectionHistory } from "@/lib/pediatric-bags/data";
import { getDrugBoxes, getDrugInspections } from "@/lib/drug-boxes/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EmsBagsPage() {
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  if (!member?.departmentId) return null;
  const departmentId = member.departmentId;
  const [department, pediatricBags, pediatricHistory, drugBoxes, drugHistory] = await Promise.all([
    supabase.from("departments").select("name").eq("id", departmentId).maybeSingle(),
    getPediatricBagsForDepartment(supabase, departmentId),
    getPediatricInspectionHistory(supabase, departmentId),
    getDrugBoxes(supabase, departmentId),
    getDrugInspections(supabase, departmentId),
  ]);
  const departmentName = department.data?.name ?? "EMS Inventory";
  const canDelete = member.role === "administrator";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <EmsInventorySwitch activeView="bags" />
      <header className="rounded-xl border border-neutral-800 bg-[#242424] p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">{departmentName}</p>
        <h1 className="mt-2 text-3xl font-black text-white">EMS Bags</h1>
        <p className="mt-2 max-w-3xl text-sm text-neutral-400">
          Manage department medical bags and review their inspection history in one place. Each bag keeps its own checklist and inspection records.
        </p>
      </header>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-black text-white">Pediatric Bags</h2>
          <p className="mt-1 text-sm text-neutral-400">Select a pediatric bag to inspect or manage its contents.</p>
        </div>
        {pediatricBags.status === "ok" ? (
          <PediatricBagsBrowser bags={pediatricBags.bags} inspections={pediatricHistory.inspections} canDeleteInspections={canDelete} />
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-5 text-sm text-amber-100">Pediatric bag records are currently unavailable.</div>
        )}
      </section>

      <section className="space-y-4 border-t border-white/10 pt-6">
        <div>
          <h2 className="text-xl font-black text-white">Drug Boxes</h2>
          <p className="mt-1 text-sm text-neutral-400">Select a squad drug box to inspect.</p>
        </div>
        {drugBoxes.status === "ok" ? (
          <>
            <DrugBoxPicker boxes={drugBoxes.boxes} />
            <DrugInspectionHistory inspections={drugHistory.status === "ok" ? drugHistory.inspections : []} canDelete={canDelete} />
          </>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-5 text-sm text-amber-100">Drug box records are currently unavailable.</div>
        )}
      </section>
    </div>
  );
}
