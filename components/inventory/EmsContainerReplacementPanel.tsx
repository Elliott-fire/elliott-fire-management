"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type ReplacementAction = {
  id: string;
  department_id: string;
  item_label: string;
  original_expiration_date: string | null;
  assignment_id: string | null;
  status: string;
};

type SupplyBatch = {
  id: string;
  lot_number: string | null;
  expiration_date: string | null;
  quantity_remaining: number;
};

export default function EmsContainerReplacementPanel({
  inspectionId,
  title,
  onDone,
}: {
  inspectionId: string;
  title: string;
  onDone: () => void;
}) {
  const [actions, setActions] = useState<ReplacementAction[]>([]);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [batches, setBatches] = useState<Record<string, SupplyBatch[]>>({});
  const [selectedBatches, setSelectedBatches] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from("ems_container_replacement_actions")
      .select("id, department_id, item_label, original_expiration_date, assignment_id, status")
      .eq("inspection_id", inspectionId)
      .order("created_at", { ascending: true });
    if (queryError) {
      setError(queryError.message || "Unable to load replacement items.");
      setLoading(false);
      setLoaded(true);
      return;
    }

    const nextActions = (data ?? []) as ReplacementAction[];
    setActions(nextActions);
    const missingAssignments = nextActions.filter((action) => action.status !== "replaced" && !action.assignment_id);
    const nextBatches: Record<string, SupplyBatch[]> = {};

    for (const action of missingAssignments) {
      const { data: supplyItems, error: itemError } = await supabase
        .from("ems_supply_items")
        .select("id")
        .eq("department_id", action.department_id)
        .ilike("item_name", `%${action.item_label}%`);

      if (itemError || !supplyItems?.length) {
        nextBatches[action.id] = [];
        continue;
      }

      const { data: supplyBatches } = await supabase
        .from("ems_supply_batches")
        .select("id, lot_number, expiration_date, quantity_remaining")
        .eq("department_id", action.department_id)
        .in("supply_item_id", supplyItems.map((item) => item.id))
        .gt("quantity_remaining", 0)
        .order("created_at", { ascending: false });

      nextBatches[action.id] = (supplyBatches ?? []) as SupplyBatch[];
    }

    setBatches(nextBatches);
    setError(null);
    setLoading(false);
    setLoaded(true);
  }, [inspectionId]);

  useEffect(() => { void load(); }, [load]);

  async function assignBatch(action: ReplacementAction) {
    const batchId = selectedBatches[action.id];
    if (!batchId) {
      setError("Choose the matching EMS supply batch first.");
      return;
    }
    setSavingId(action.id);
    setError(null);
    const { error: rpcError } = await supabase.rpc("assign_ems_container_replacement_batch", {
      p_action_id: action.id,
      p_batch_id: batchId,
    });
    if (rpcError) {
      setError(rpcError.message || "Unable to link this supply batch.");
      setSavingId(null);
      return;
    }
    await load();
    setSavingId(null);
  }

  async function replace(action: ReplacementAction) {
    const expirationDate = dates[action.id];
    if (!expirationDate) {
      setError("Enter the expiration date on the replacement supply.");
      return;
    }
    setSavingId(action.id);
    setError(null);
    const { error: rpcError } = await supabase.rpc("record_ems_container_inspection_replacement", {
      p_action_id: action.id,
      p_new_expiration_date: expirationDate,
    });
    if (rpcError) {
      setError(rpcError.message || "Unable to record this replacement.");
      setSavingId(null);
      return;
    }
    await load();
    setSavingId(null);
  }

  const outstanding = actions.filter((action) => action.status !== "replaced");

  return (
    <section className="rounded-2xl border border-red-500/40 bg-[#242424] p-5 text-white">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-400">Inventory follow-up</p>
      <h2 className="mt-2 text-2xl font-black">{title}</h2>
      <p className="mt-2 text-sm text-neutral-300">
        The inspection is saved. Link the expired item to its EMS supply batch, then record the expiration date of the replacement. You can also leave it outstanding and return later.
      </p>
      {loading ? <p className="mt-4 text-sm text-neutral-400">Loading expired items…</p> : null}
      {loaded && outstanding.length === 0 ? (
        <p className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-sm text-emerald-200">
          No replacement actions are outstanding for this inspection.
        </p>
      ) : null}
      <div className="mt-4 space-y-3">
        {outstanding.map((action) => (
          <div key={action.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div>
              <p className="font-bold">{action.item_label}</p>
              <p className="mt-1 text-xs text-red-200">
                {action.original_expiration_date ? `Original batch expired ${new Date(action.original_expiration_date + "T00:00:00").toLocaleDateString()}` : "Expired supply"}
              </p>
            </div>
            {!action.assignment_id ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-semibold text-amber-300">Link the existing EMS supply batch</p>
                {(batches[action.id] ?? []).length > 0 ? (
                  <>
                    <label className="block text-xs font-semibold text-neutral-300">
                      Matching supply batch
                      <select
                        value={selectedBatches[action.id] ?? ""}
                        onChange={(event) => setSelectedBatches((current) => ({ ...current, [action.id]: event.target.value }))}
                        className="mt-1 min-h-12 w-full rounded-lg border border-white/15 bg-[#111] px-3 text-sm text-white"
                      >
                        <option value="">Select a batch…</option>
                        {(batches[action.id] ?? []).map((batch) => (
                          <option key={batch.id} value={batch.id}>
                            {batch.lot_number || "No lot number"} · Expires {batch.expiration_date || "No date"} · Qty {batch.quantity_remaining}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" disabled={savingId !== null} onClick={() => void assignBatch(action)}
                      className="min-h-11 w-full rounded-lg border border-amber-400/30 bg-amber-500/15 px-4 text-sm font-bold text-amber-100 disabled:opacity-50">
                      {savingId === action.id ? "Linking batch…" : "Link This Batch"}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-neutral-400">No matching available batch was found in this department’s EMS Supplies inventory. Add the supply and receive a batch first.</p>
                )}
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                <label className="text-xs font-semibold text-neutral-300">
                  New supply expiration date
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={dates[action.id] ?? ""}
                    onChange={(event) => setDates((current) => ({ ...current, [action.id]: event.target.value }))}
                    className="mt-1 min-h-12 w-full rounded-lg border border-white/15 bg-[#111] px-3 text-base text-white"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingId !== null}
                  onClick={() => void replace(action)}
                  className="min-h-12 w-full rounded-lg bg-red-600 px-5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {savingId === action.id ? "Saving…" : "Record Replacement"}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-red-950/50 p-3 text-sm text-red-200">{error}</p> : null}
      <button type="button" onClick={onDone} className="mt-5 min-h-12 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-bold text-white">
        {outstanding.length > 0 ? "Do This Later — Keep Outstanding" : "Return to Inventory"}
      </button>
    </section>
  );
}
