"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type ReplacementAction = {
  id: string;
  item_label: string;
  assignment_id: string | null;
  original_expiration_date: string | null;
  status: "outstanding" | "replaced";
  replacement_expiration_date: string | null;
  replaced_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function normalizeTypedDate(value: string) {
  return value.replace(/[^0-9/]/g, "").slice(0, 10);
}

function parseExpirationDate(value: string) {
  const raw = value.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  const digits = raw.replace(/\D/g, "");
  const parts = match ? [match[1], match[2], match[3]] : digits.length === 8
    ? [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    : null;
  if (!parts) return null;
  const month = Number(parts[0]);
  const day = Number(parts[1]);
  const year = Number(parts[2]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  const iso = String(year).padStart(4, "0") + "-" + parts[0] + "-" + parts[1];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date < today) return null;
  return iso;
}

export default function EmsInspectionReplacementActions({ inspectionId, completionPrompt = false }: { inspectionId: string; completionPrompt?: boolean }) {
  const [actions, setActions] = useState<ReplacementAction[]>([]);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(completionPrompt);

  const loadActions = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from("ems_container_replacement_actions")
      .select("id,item_label,assignment_id,original_expiration_date,status,replacement_expiration_date,replaced_at")
      .eq("inspection_id", inspectionId)
      .order("created_at", { ascending: true });
    if (loadError) {
      setError(loadError.message);
      setActions([]);
    } else {
      setActions((data ?? []) as ReplacementAction[]);
      setError(null);
    }
    setLoading(false);
  }, [inspectionId]);

  useEffect(() => {
    void loadActions();
  }, [loadActions]);

  async function recordReplacement(action: ReplacementAction) {
    const typedDate = dates[action.id] ?? "";
    const expirationDate = parseExpirationDate(typedDate);
    if (!expirationDate) {
      setError("Enter a valid future date in MM/DD/YYYY format (for example, 11/28/2028).");
      return;
    }
    setSavingId(action.id);
    setError(null);
    setMessage(null);
    const { error: saveError } = await supabase.rpc("record_ems_container_inspection_replacement", {
      p_action_id: action.id,
      p_new_expiration_date: expirationDate,
    });
    if (saveError) {
      setError(saveError.message || "Unable to record this replacement.");
      setSavingId(null);
      return;
    }
    setMessage(`${action.item_label} replacement recorded.`);
    await loadActions();
    setSavingId(null);
  }

  if (loading) return <section className="rounded-2xl border border-neutral-800 bg-[#2E2E2E] p-5"><p className="text-sm text-neutral-400">Loading replacement records…</p></section>;
  if (actions.length === 0 && !error) return null;

  return (
    <section className="rounded-2xl border border-neutral-800 bg-[#2E2E2E] p-5">
      <h2 className="text-xl font-bold text-white">Expired Items & Replacement Follow-up</h2>
      <p className="mt-1 text-sm text-neutral-300">This section tracks corrective action separately. The original inspection remains unchanged.</p>
      {completionPrompt && promptOpen && actions.some((action) => action.status === "outstanding") ? <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/25 p-4"><p className="font-semibold text-amber-100">Inspection saved. What would you like to do with the expired items?</p><p className="mt-1 text-sm text-amber-100/80">Record a replacement now using the date fields below, or leave an item outstanding and finish the inspection. You can return here later to record it.</p><button type="button" onClick={() => setPromptOpen(false)} className="mt-3 rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">Not replaced yet — finish inspection</button></div> : null}
      {actions.length === 0 ? <p className="mt-3 text-sm text-neutral-400">No replacement actions were generated for this inspection.</p> : (
        <div className="mt-4 space-y-3">
          {actions.map((action) => (
            <div key={action.id} className="rounded-xl border border-white/10 bg-[#1b1b1b] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-white">{action.item_label}</p>
                <span className={action.status === "replaced" ? "rounded-full border border-emerald-500/40 bg-emerald-950/30 px-3 py-1 text-xs font-bold text-emerald-200" : "rounded-full border border-amber-500/40 bg-amber-950/30 px-3 py-1 text-xs font-bold text-amber-200"}>
                  {action.status === "replaced" ? "REPLACED" : "REPLACEMENT OUTSTANDING"}
                </span>
              </div>
              <p className="mt-1 text-xs text-neutral-400">Original expiration: {formatDate(action.original_expiration_date)}</p>
              {action.status === "replaced" ? (
                <p className="mt-2 text-sm text-emerald-200">Replacement recorded {action.replaced_at ? new Date(action.replaced_at).toLocaleString() : ""} · New expiration: {formatDate(action.replacement_expiration_date)}</p>
              ) : (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="min-w-[190px] flex-1">
                    <span className="mb-1 block text-xs font-semibold text-neutral-300">New expiration date</span>
                    <input type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="MM/DD/YYYY (or 12312028)" value={dates[action.id] ?? ""} onChange={(event) => setDates((current) => ({ ...current, [action.id]: normalizeTypedDate(event.target.value) }))} aria-label={`New expiration date for ${action.item_label}`} className="w-full rounded-lg border border-white/15 bg-[#252525] px-3 py-2 text-sm text-white placeholder:text-neutral-500" />
                  </label>
                  <button type="button" disabled={savingId === action.id} onClick={() => void recordReplacement(action)} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60">
                    {savingId === action.id ? "Saving…" : "Record Replacement"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {error ? <p className="mt-3 rounded-lg border border-red-500/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-200">{message}</p> : null}
    </section>
  );
}
