import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import DepartmentMeetingLog from "@/components/training/DepartmentMeetingLog";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export default async function MobileMeetingPage() {
 const supabase = await createSupabaseServerClient();
 const member = await getCurrentMember(supabase);
 if (!member?.departmentId) redirect("/login");
 return <main className="min-h-screen bg-[#090909] px-4 py-5 text-white"><div className="mx-auto max-w-2xl space-y-5"><Link href="/mobile" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white/65"><ArrowLeft className="h-4 w-4"/>Back to Field Actions</Link><DepartmentMeetingLog departmentId={member.departmentId} autoOpen showButton={false}/></div></main>;
}
