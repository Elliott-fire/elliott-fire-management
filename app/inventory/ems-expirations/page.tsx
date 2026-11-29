import Link from "next/link";
import EmsInventorySwitch from "@/components/inventory/EmsInventorySwitch";
import EmsExpirationSettings from "@/components/inventory/EmsExpirationSettings";
import { getCurrentMember } from "@/lib/current-member";
import { hasDepartmentPermission } from "@/lib/member-permissions";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type ExpirationRow = { id: string; name: string; detail: string; expirationDate: string; quantity: number | null; source: string };
function snapshotRows(rows: Array<Record<string, unknown>>, source: string): ExpirationRow[] {
  return rows.flatMap((row) => {
    const snapshots = Array.isArray(row.expiration_snapshot) ? row.expiration_snapshot : [];
    return snapshots.flatMap((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const value = entry as Record<string, unknown>;
      if (typeof value.expiration_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.expiration_date)) return [];
      return [{
        id: String(row.id) + "-" + index,
        name: typeof value.supply_name === "string" ? value.supply_name : "EMS item",
        detail: typeof row.container_name === "string" ? row.container_name : source,
        expirationDate: value.expiration_date,
        quantity: typeof value.quantity_in_container === "number" ? value.quantity_in_container : null,
        source,
      }];
    });
  });
}
function ExpirationSection({ title, rows }: { title: string; rows: ExpirationRow[] }) {
  const today = new Date().toISOString().slice(0, 10);
  return <section className="rounded-2xl border border-neutral-800 bg-[#242424] p-5">
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-white">{title}</h2><span className="text-xs text-neutral-500">{rows.length} recorded</span></div>
    {rows.length ? <div className="mt-4 space-y-2">{rows.sort((a,b)=>a.expirationDate.localeCompare(b.expirationDate)).map((row)=>
      <div key={row.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-3 ${row.expirationDate < today ? "border-red-500/40 bg-red-950/20" : "border-white/10 bg-[#1b1b1b]"}`}>
        <div><p className="text-sm font-semibold text-white">{row.name}</p><p className="mt-1 text-xs text-neutral-400">{row.detail}{row.quantity !== null ? ` · Qty ${row.quantity}` : ""}</p></div>
        <div className="text-right"><p className={`text-sm font-semibold ${row.expirationDate < today ? "text-red-300" : "text-neutral-200"}`}>{new Date(row.expirationDate+"T00:00:00").toLocaleDateString()}</p><p className={`text-[11px] font-semibold uppercase ${row.expirationDate < today ? "text-red-300" : "text-neutral-500"}`}>{row.expirationDate < today ? "Expired" : row.expirationDate === today ? "Expires today" : "Upcoming"}</p></div>
      </div>)}</div> : <p className="mt-4 text-sm text-neutral-500">No expiration dates recorded.</p>}
  </section>;
}

export default async function EmsExpirationsPage() {
  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  const departmentId = member?.departmentId ?? null;
  if (!departmentId) return <div className="rounded-xl border border-white/10 bg-[#242424] p-6 text-sm text-neutral-300">Select a department to manage EMS settings.</div>;
  const [{ data: department }, canManage] = await Promise.all([
    supabase.from("departments").select("name, ems_expiration_tracking_enabled").eq("id", departmentId).maybeSingle(),
    hasDepartmentPermission(supabase, departmentId, member?.role, "inventory_management"),
  ]);
  const enabled = department?.ems_expiration_tracking_enabled === true;
  let supplyRows: ExpirationRow[] = [];
  let pediatricRows: ExpirationRow[] = [];
  let drugRows: ExpirationRow[] = [];
  if (enabled) {
    const [supplies, bags, boxes] = await Promise.all([
      supabase.from("ems_supply_batches").select("id, expiration_date, quantity_remaining, supply:ems_supply_items!inner(item_name, unit_of_measure)").eq("department_id", departmentId).gt("quantity_remaining", 0).not("expiration_date", "is", null).order("expiration_date"),
      supabase.from("pediatric_bag_inspections").select("id, pediatric_bag_id, created_at, bag:pediatric_bags!inner(bag_label), results:pediatric_bag_checklist_results(expiration_snapshot)").eq("department_id", departmentId).order("created_at", { ascending: false }).limit(100),
      supabase.from("drug_box_inspections").select("id, drug_box_id, created_at, squad_number, unit_number, results:drug_box_checklist_results(expiration_snapshot)").eq("department_id", departmentId).order("created_at", { ascending: false }).limit(100),
    ]);
    supplyRows = (supplies.data ?? []).flatMap((row) => {
      const supply = Array.isArray(row.supply) ? row.supply[0] : row.supply;
      if (!row.expiration_date) return [];
      return [{ id: row.id, name: supply?.item_name ?? "EMS supply", detail: "EMS Supply Locker", expirationDate: row.expiration_date, quantity: Number(row.quantity_remaining), source: "EMS Supplies" }];
    });
    const latestBagInspections = new Map<string, NonNullable<typeof bags.data>[number]>();
    for (const inspection of bags.data ?? []) {
      if (inspection.pediatric_bag_id && !latestBagInspections.has(inspection.pediatric_bag_id)) latestBagInspections.set(inspection.pediatric_bag_id, inspection);
    }
    pediatricRows = snapshotRows(Array.from(latestBagInspections.values()).flatMap((inspection) => {
      const bag = Array.isArray(inspection.bag) ? inspection.bag[0] : inspection.bag;
      const results = Array.isArray(inspection.results) ? inspection.results : [];
      return results.map((result) => ({ ...result, id: inspection.id, container_name: bag?.bag_label ?? "Pediatric Bag" }));
    }), "Pediatric Bag");
    const latestDrugBoxInspections = new Map<string, NonNullable<typeof boxes.data>[number]>();
    for (const inspection of boxes.data ?? []) {
      if (inspection.drug_box_id && !latestDrugBoxInspections.has(inspection.drug_box_id)) latestDrugBoxInspections.set(inspection.drug_box_id, inspection);
    }
    drugRows = snapshotRows(Array.from(latestDrugBoxInspections.values()).flatMap((inspection) => {
      const results = Array.isArray(inspection.results) ? inspection.results : [];
      const label = [inspection.squad_number, inspection.unit_number].filter(Boolean).join(" · ") || "Drug Box";
      return results.map((result) => ({ ...result, id: inspection.id, container_name: label }));
    }), "Drug Box");
  }
  return <div className="mx-auto max-w-5xl space-y-5">
    <EmsInventorySwitch activeView="supplies" />
    <div><p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-red-500">EMS Inventory</p><h1 className="mt-2 text-3xl font-bold text-white">Expiration Dates</h1><p className="mt-2 text-sm text-neutral-400">{department?.name ?? "Your Department"}</p></div>
    <EmsExpirationSettings initialEnabled={enabled} canManage={canManage} isPreview={process.env.VERCEL_ENV === "preview"} />
    {enabled ? <>
      <ExpirationSection title="EMS Supplies" rows={supplyRows} />
      <ExpirationSection title="Pediatric Bags" rows={pediatricRows} />
      <ExpirationSection title="Drug Boxes" rows={drugRows} />
    </> : <div className="rounded-xl border border-white/10 bg-[#1b1b1b] p-5 text-sm text-neutral-400">Turn on expiration tracking to view expiration dates across EMS supplies, pediatric bags, and drug boxes.</div>}
    <Link href="/inventory/ems-supplies" className="inline-flex rounded-lg border border-white/10 bg-[#1b1b1b] px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-[#2e2e2e]">Back to EMS Supplies</Link>
  </div>;
}
