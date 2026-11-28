import Link from "next/link";
import { redirect } from "next/navigation";
import PediatricBagChecklistWorkspace from "@/components/inventory/PediatricBagChecklistWorkspace";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getDepartmentMemberOptions, getPediatricBagChecklist } from "@/lib/pediatric-bags/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MobilePediatricBagCheckPage({ params }: { params: Promise<{ bagId: string }> }) {
  const { bagId } = await params;
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  if (!member?.departmentId) redirect("/login");

  const result = await getPediatricBagChecklist(supabase, bagId, member.departmentId, member.id);
  if (result.status !== "ok") {
    return (
      <main className="min-h-screen bg-[#080808] px-4 py-5 text-white">
        <Link href="/mobile/ems-bag-checks" className="mb-5 inline-flex min-h-11 items-center text-sm font-bold text-white/65">← Back to EMS Bag Check</Link>
        <section className="rounded-2xl border border-white/10 bg-[#171717] p-5">
          <h1 className="text-xl font-black">Pediatric Bag unavailable</h1>
          <p className="mt-2 text-sm text-white/65">{result.status === "missing_schema" ? "The pediatric checklist setup is unavailable." : result.status === "forbidden" ? "You do not have access to this bag." : "This bag could not be found."}</p>
        </section>
      </main>
    );
  }

  const availableMembers = await getDepartmentMemberOptions(supabase, member.departmentId);
  return (
    <main className="min-h-screen bg-[#080808] px-3 pb-10 pt-3 text-white sm:px-5">
      <div className="mx-auto w-full max-w-3xl">
        <Link href="/mobile/ems-bag-checks" className="mb-3 inline-flex min-h-11 items-center text-sm font-bold text-white/65">← Back to EMS Bag Check</Link>
        <PediatricBagChecklistWorkspace
          departmentId={member.departmentId}
          bagId={result.bag.id}
          bagLabel={result.bag.bagLabel}
          inspectorName={member.name}
          currentMemberId={member.id}
          availableMembers={availableMembers}
          backHref="/mobile/ems-bag-checks"
          items={result.items}
          progressRows={result.progress}
        />
      </div>
    </main>
  );
}
