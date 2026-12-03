import { redirect } from "next/navigation";
import MobilePediatricBagCheck from "@/components/mobile/MobilePediatricBagCheck";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getDepartmentMemberOptions, getPediatricBagChecklist, getPediatricBagExpirationWarnings, getPediatricBagsForDepartment } from "@/lib/pediatric-bags/data";
import { getDrugBoxes } from "@/lib/drug-boxes/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MobileEmsBagCheckPage() {
  const supabase = await createSupabaseServerClient();
  const currentMember = await getCurrentMember(supabase);
  if (!currentMember?.departmentId) redirect("/login");

  const [bagsResult, availableMembers, drugBoxesResult] = await Promise.all([
    getPediatricBagsForDepartment(supabase, currentMember.departmentId),
    getDepartmentMemberOptions(supabase, currentMember.departmentId),
    getDrugBoxes(supabase, currentMember.departmentId),
  ]);
  if (bagsResult.status !== "ok") {
    return (
      <main className="min-h-screen bg-[#080808] px-4 py-6 text-white">
        <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-[#151515] p-5">
          <h1 className="text-2xl font-black">EMS Bag Check</h1>
          <p className="mt-3 text-sm text-white/60">
            {bagsResult.status === "missing_schema" ? "Pediatric bags are not configured for this department yet." : "Unable to load pediatric bags. Please try again."}
          </p>
        </div>
      </main>
    );
  }

  const bags = await Promise.all(bagsResult.bags.map(async (bag) => {
    const [result, expiredItems] = await Promise.all([
      getPediatricBagChecklist(supabase, bag.id, currentMember.departmentId, currentMember.id),
      getPediatricBagExpirationWarnings(supabase, bag.id, currentMember.departmentId),
    ]);
    return { id: bag.id, bagLabel: bag.bagLabel, displayName: bag.displayName, items: result.status === "ok" ? result.items : [], expiredItems };
  }));

  return <MobilePediatricBagCheck departmentId={currentMember.departmentId} currentMemberId={currentMember.id}
    inspectorName={currentMember.name} bags={bags} availableMembers={availableMembers} drugBoxes={drugBoxesResult.status === "ok" ? drugBoxesResult.boxes : []} />;
}
