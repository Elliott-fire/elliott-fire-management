import Link from "next/link";
import { redirect } from "next/navigation";
import DrugBoxChecklistWorkspace from "@/components/inventory/DrugBoxChecklistWorkspace";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getDrugBox } from "@/lib/drug-boxes/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MobileDrugBoxCheckPage({ params }: { params: Promise<{ boxId: string }> }) {
  const { boxId } = await params;
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  if (!member?.departmentId) redirect("/login");
  const box = await getDrugBox(supabase, member.departmentId, boxId);

  if (typeof box === "string") {
    return (
      <main className="min-h-screen bg-[#080808] px-4 py-5 text-white">
        <Link href="/mobile/ems-bag-checks" className="mb-5 inline-flex min-h-11 items-center text-sm font-bold text-white/65">← Back to EMS Bag Check</Link>
        <section className="rounded-2xl border border-white/10 bg-[#171717] p-5">
          <h1 className="text-xl font-black">Drug box unavailable</h1>
          <p className="mt-2 text-sm text-white/65">{box === "missing_schema" ? "Drug box checklist setup is unavailable." : "This drug box could not be found."}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080808] px-3 pb-10 pt-3 text-white sm:px-5">
      <div className="mx-auto w-full max-w-3xl">
        <Link href="/mobile/ems-bag-checks" className="mb-3 inline-flex min-h-11 items-center text-sm font-bold text-white/65">← Back to EMS Bag Check</Link>
        <DrugBoxChecklistWorkspace box={box} backHref="/mobile/ems-bag-checks" />
      </div>
    </main>
  );
}
