import { redirect } from "next/navigation";
import EmsInventorySwitch from "@/components/inventory/EmsInventorySwitch";
import PediatricBagsBrowser from "@/components/inventory/PediatricBagsBrowser";
import DrugBoxPicker from "@/components/inventory/DrugBoxPicker";
import DrugInspectionHistory from "@/components/inventory/DrugInspectionHistory";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getPediatricBagsForDepartment, getPediatricInspectionHistory } from "@/lib/pediatric-bags/data";
import { getDrugBoxes, getDrugInspections } from "@/lib/drug-boxes/data";

export default async function EmsBagsPage() {
  const supabase = await createSupabaseServerClient();
  const currentMember = await getCurrentMember(supabase);
  const departmentId = currentMember?.departmentId ?? null;
  if (!departmentId) redirect("/login");
  const canDeleteInspections = currentMember?.role === "administrator" && departmentId !== null;

  let departmentName: string | null = null;
  if (departmentId) {
    const { data } = await supabase.from("departments").select("name").eq("id", departmentId).maybeSingle();
    departmentName = typeof data?.name === "string" ? data.name : null;
  }

  const [pediatricBags, pediatricHistory, drugBoxes, drugHistory] = await Promise.all([
    getPediatricBagsForDepartment(supabase, departmentId),
    getPediatricInspectionHistory(supabase, departmentId),
    getDrugBoxes(supabase, departmentId),
    getDrugInspections(supabase, departmentId),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <EmsInventorySwitch activeView="ems-bags" />
      <section className="rounded-xl border border-neutral-800 bg-[#242424] p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
          {departmentName ?? "EMS Inventory"}
        </p>
        <h1 className="mt-2 text-2xl font-black text-white">EMS Bags</h1>
        <p className="mt-2 text-sm text-neutral-400">
          Open and inspect any department EMS bag or drug box. Each container keeps its own inspection history.
        </p>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-black text-white">Pediatric Bags</h2>
          <p className="mt-1 text-sm text-neutral-400">Select an individual pediatric bag to start its inspection.</p>
        </div>
        {pediatricBags.status === "ok" ? (
          <PediatricBagsBrowser
            bags={pediatricBags.bags}
            inspections={pediatricHistory.status === "ok" ? pediatricHistory.inspections : []}
            canDeleteInspections={canDeleteInspections}
          />
        ) : (
          <p className="rounded-xl border border-white/10 bg-[#1b1b1b] p-4 text-sm text-neutral-400">
            {pediatricBags.status === "missing_schema"
              ? "Pediatric bags are not configured for this department."
              : "Pediatric bags could not be loaded."}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-black text-white">Drug Boxes</h2>
          <p className="mt-1 text-sm text-neutral-400">Select an individual squad drug box to start its inspection.</p>
        </div>
        {drugBoxes.status === "ok" ? (
          <>
            <DrugBoxPicker boxes={drugBoxes.boxes} />
            <DrugInspectionHistory
              inspections={drugHistory.status === "ok" ? drugHistory.inspections : []}
              canDelete={currentMember?.role === "administrator"}
            />
          </>
        ) : (
          <p className="rounded-xl border border-white/10 bg-[#1b1b1b] p-4 text-sm text-neutral-400">
            {drugBoxes.status === "missing_schema"
              ? "Drug boxes are not configured for this department."
              : "Drug boxes could not be loaded."}
          </p>
        )}
      </section>
    </div>
  );
}
