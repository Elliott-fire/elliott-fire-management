import Link from "next/link";
import { redirect } from "next/navigation";
import DrugBoxChecklistLoader from "@/components/inventory/DrugBoxChecklistLoader";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getDrugBox } from "@/lib/drug-boxes/data";

interface MobileDrugBoxCheckPageProps {
  params: Promise<{ boxId: string }>;
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MobileDrugBoxCheckPage({ params }: MobileDrugBoxCheckPageProps) {
  const { boxId } = await params;
  const supabase = await createSupabaseServerClient();
  const currentMember = await getCurrentMember(supabase);
  if (!currentMember?.departmentId) redirect("/login");

  const box = await getDrugBox(supabase, currentMember.departmentId, boxId);

  return (
    <main className="min-h-screen bg-[#080808] px-3 py-4 pb-10 text-white">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href="/mobile/ems-bag-check" className="inline-flex min-h-11 items-center text-sm font-bold text-white/60">
          ← All EMS Bags
        </Link>
        {box === "missing_schema" ? (
          <section className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5">
            <p className="font-bold text-amber-200">Drug Box inspections are not set up yet.</p>
          </section>
        ) : box === "not_found" || box === "forbidden" ? (
          <section className="rounded-2xl border border-white/10 bg-[#151515] p-5">
            <p className="font-bold">Drug box not found.</p>
          </section>
        ) : (
          <DrugBoxChecklistLoader box={box} returnPath="/mobile/ems-bag-check" />
        )}
      </div>
    </main>
  );
}
