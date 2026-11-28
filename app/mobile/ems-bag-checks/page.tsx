import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getPediatricBagsForDepartment } from "@/lib/pediatric-bags/data";
import { getDrugBoxes } from "@/lib/drug-boxes/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MobileEmsBagChecksPage() {
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  if (!member?.departmentId) redirect("/login");

  const [pediatric, drug] = await Promise.all([
    getPediatricBagsForDepartment(supabase, member.departmentId),
    getDrugBoxes(supabase, member.departmentId),
  ]);

  return (
    <main className="min-h-screen bg-[#080808] px-4 pb-10 pt-5 text-white sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <Link href="/mobile" className="inline-flex min-h-12 items-center text-sm font-bold text-white/65">Back to Field Actions</Link>
        <header className="rounded-[24px] border border-white/12 bg-[linear-gradient(145deg,rgba(35,35,35,0.98),rgba(10,10,10,0.98))] p-5">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-[#ef2b2d]">Field Action</p>
          <h1 className="mt-2 text-3xl font-black">EMS Bag Check</h1>
          <p className="mt-2 text-sm leading-6 text-white/60">Choose the bag or drug box you are checking. Each one opens its normal checklist, including expiration warnings and PASS / EXPIRED / MISSING statuses.</p>
        </header>

        <section className="space-y-3">
          <div><h2 className="text-lg font-black">Pediatric Bags</h2><p className="text-xs text-white/45">Select a pediatric bag</p></div>
          {pediatric.status === "ok" && pediatric.bags.length ? pediatric.bags.map((bag) => (
            <Link key={bag.id} href={`/mobile/ems-bag-checks/pediatric/${bag.id}`} className="flex min-h-[76px] items-center justify-between rounded-2xl border border-white/12 bg-[#171717] px-5 py-4 active:scale-[0.99]">
              <span><span className="block text-lg font-black">Pediatric Bag {bag.bagLabel}</span><span className="mt-1 block text-xs font-semibold uppercase tracking-wider text-white/40">Start check</span></span>
              <span className="text-2xl text-[#ef2b2d]">›</span>
            </Link>
          )) : <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/55">No pediatric bags are available.</p>}
        </section>

        <section className="space-y-3 border-t border-white/10 pt-5">
          <div><h2 className="text-lg font-black">Drug Boxes</h2><p className="text-xs text-white/45">Select a squad drug box</p></div>
          {drug.status === "ok" && drug.boxes.length ? drug.boxes.map((box) => (
            <Link key={box.id} href={`/mobile/ems-bag-checks/drug-box/${box.id}`} className="flex min-h-[76px] items-center justify-between rounded-2xl border border-white/12 bg-[#171717] px-5 py-4 active:scale-[0.99]">
              <span><span className="block text-lg font-black">Squad {box.squadNumber} Drug Box</span><span className="mt-1 block text-xs font-semibold uppercase tracking-wider text-white/40">Start check</span></span>
              <span className="text-2xl text-[#ef2b2d]">›</span>
            </Link>
          )) : <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/55">No drug boxes are available.</p>}
        </section>
      </div>
    </main>
  );
}
