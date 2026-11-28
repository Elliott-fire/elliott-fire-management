"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type ReplacementAction = {
  id: string;
  item_label: string;
  original_expiration_date: string | null;
  replacement_expiration_date: string | null;
  status: string;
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
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from("ems_container_replacement_actions")
      .select("id, item_label, original_expiration_date, replacement_expiration_date, status")
      .eq("inspection_id", inspectionId)
      .order("created_at", { ascending: true });
    if (queryError) {
      setError(queryError.message || "Unable to load replacement items.");
    } else {
      setActions((data ?? []) as ReplacementAction[]);
      setError(null);
    }
    setLoading(false);
    setLoaded(true);
  }, [inspectionId]);

  useEffect(() => { void load(); }, [load]);

  async function postponeAndClose() {\n    setSavingId("postpone");\n    setError(null);\n    const { error: rpcError } = await supabase.rpc("postpone_ems_container_replacement_actions", {\n      p_inspection_id: inspectionId,\n    });\n    if (rpcError) {\n      setError(rpcError.message || "Unable to keep these replacement items outstanding.");\n      setSavingId(null);\n      return;\n    }\n    onDone();\n  }\n\n  async function saveReplacementDate(action: ReplacementAction) {
    const expirationDate = dates[action.id];
    if (!expirationDate) {
      setError("Enter the expiration date on the replacement item.");
      return;
    }
    setSavingId(action.id);
    setError(null);
    const { error: rpcError } = await supabase.rpc("record_ems_container_replacement_date", {
      p_action_id: action.id,
      p_new_expiration_date: expirationDate,
    });
    if (rpcError) {
      setError(rpcError.message || "Unable to save the replacement expiration date.");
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
        Enter the expiration date printed on the new item placed in the bag or drug box. You can leave this open and come back later if the item has not been replaced yet.
      </p>
      {loading ? <p className="mt-4 text-sm text-neutral-400">Loading expired items…</p> : null}
      {loaded && outstanding.length === 0 ? (
        <p className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-sm text-emerald-200">
          All replacement dates have been recorded for this inspection.
        </p>
      ) : null}
      <div className="mt-4 space-y-3">
        {outstanding.map((action) => (
          <div key={action.id} className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-black/20 p-4">
            <p className="font-bold">{action.item_label}</p>
            <p className="mt-1 text-xs text-red-200">
              {action.original_expiration_date
                ? `Expired ${new Date(action.original_expiration_date + "T00:00:00").toLocaleDateString()}`
                : "Marked expired during inspection"}
            </p>
            <label className="mt-3 block text-sm font-semibold text-neutral-200">
              New item's expiration date
              <input
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={dates[action.id] ?? ""}
                onChange={(event) => setDates((current) => ({ ...current, [action.id]: event.target.value }))}
                className="mt-2 block min-h-12 w-full min-w-0 max-w-full box-border appearance-none rounded-lg border border-white/15 bg-[#111] px-3 text-base text-white"
              />
            </label>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={() => void saveReplacementDate(action)}
              className="mt-3 min-h-12 w-full rounded-lg bg-red-600 px-5 text-sm font-bold text-white disabled:opacity-50"
            >
              {savingId === action.id ? "Saving…" : "Save Replacement Date"}
            </button>
          </div>
        ))}
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-red-950/50 p-3 text-sm text-red-200">{error}</p> : null}
      <button type="button" disabled={savingId !== null} onClick={() => void postponeAndClose()} className="mt-5 min-h-12 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-bold text-white disabled:opacity-50">
        {savingId === "postpone" ? "Saving…" : outstanding.length > 0 ? "Do This Later — Keep Outstanding" : "Done"}
      </button>
    </section>
  );
}
