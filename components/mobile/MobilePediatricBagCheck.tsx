"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock3 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PediatricParticipantsPanel, { type PediatricParticipant } from "@/components/inventory/PediatricParticipantsPanel";
import type { PediatricTemplateItemRow } from "@/lib/pediatric-bags/data";

type Bag = { id: string; bagLabel: string; displayName: string; items: PediatricTemplateItemRow[] };
type Props = {
  departmentId: string;
  currentMemberId: string;
  inspectorName: string;
  bags: Bag[];
  availableMembers: PediatricParticipant[];
};

type Status = "checked" | "expired" | "deficiency";
type Progress = Record<string, Status>;

const bagArtwork: Record<string, string> = {
  A: "/branding/images/Pediatric%20Bag%20A%20Emergency%20Emblem.png",
  B: "/branding/images/Futuristic%20Pediatric%20Bag%20B%20Emblem.png",
  C: "/branding/images/Industrial%20Pediatric%20Bag%20C%20Emblem.png",
  D: "/branding/images/Industrial%20Pediatric%20bag%20d%20EMS%20Emblem.png",
};

export default function MobilePediatricBagCheck({
  departmentId, currentMemberId, inspectorName, bags, availableMembers,
}: Props) {
  const [selectedBagId, setSelectedBagId] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeMessage, setCompleteMessage] = useState<string | null>(null);

  const selectedBag = bags.find((bag) => bag.id === selectedBagId) ?? null;

  useEffect(() => {
    if (!selectedBagId) {
      setSessionId(null);
      setSessionError(null);
      return;
    }
    let cancelled = false;
    setProgress({});
    setSaveError(null);
    setCompleteMessage(null);
    async function startSession() {
      const { data, error } = await supabase.rpc("get_or_create_pediatric_bag_check_session", {
        p_pediatric_bag_id: selectedBagId,
        p_existing_session_id: null,
        p_selected_result: null,
      });
      if (cancelled) return;
      if (error || typeof data !== "string") {
        setSessionError(error?.message || "Unable to start this bag check.");
        return;
      }
      setSessionId(data);
    }
    void startSession();
    return () => { cancelled = true; };
  }, [selectedBagId]);

  const groupedItems = useMemo(() => {
    if (!selectedBag) return [];
    const groups = new Map<string, PediatricTemplateItemRow[]>();
    for (const item of selectedBag.items) {
      const key = item.sectionName || "General";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return Array.from(groups, ([sectionName, items]) => ({
      sectionName, items: items.sort((a, b) => a.displayOrder - b.displayOrder),
    }));
  }, [selectedBag]);

  async function setItemStatus(item: PediatricTemplateItemRow, status: Status) {
    if (!selectedBag || !sessionId) return;
    setSaveError(null);
    setSavingItemId(item.id);
    const { error } = await supabase.from("pediatric_bag_checklist_progress").upsert({
      department_id: departmentId,
      pediatric_bag_id: selectedBag.id,
      member_id: currentMemberId,
      checklist_item_id: item.id,
      status,
      note: null,
    }, { onConflict: "department_id,pediatric_bag_id,member_id,checklist_item_id" });
    if (error) {
      setSaveError(error.message || "Unable to save this item.");
      setSavingItemId(null);
      return;
    }
    setProgress((current) => ({ ...current, [item.id]: status }));
    setSavingItemId(null);
  }

  async function completeCheck() {
    if (!selectedBag || !sessionId) return;
    setCompleting(true);
    setCompleteMessage(null);
    const unchecked = selectedBag.items.some((item) => !progress[item.id]);
    const expired = selectedBag.items.some((item) => progress[item.id] === "expired");
    const missing = selectedBag.items.some((item) => progress[item.id] === "deficiency");
    const unresolved = selectedBag.items.some((item) => item.isRequired && item.requiredQuantity === null);
    const finalStatus = unchecked || expired || missing || unresolved ? "needs_attention" : "ready";
    const { data: resolvedSessionId, error: sessionError } = await supabase.rpc(
      "get_or_create_pediatric_bag_check_session",
      {
        p_pediatric_bag_id: selectedBag.id,
        p_existing_session_id: sessionId,
        p_selected_result: finalStatus,
      },
    );
    if (sessionError || typeof resolvedSessionId !== "string") {
      setCompleteMessage(sessionError?.message || "Unable to validate this inspection session.");
      setCompleting(false);
      return;
    }

    const { error } = await supabase.rpc("complete_pediatric_bag_check", {
      p_session_id: resolvedSessionId,
      p_final_status: finalStatus,
      p_notes: null,
    });
    if (error) {
      setCompleteMessage(error.message || "Unable to complete this inspection.");
      setCompleting(false);
      return;
    }
    setSelectedBagId(null);
    setSessionId(null);
    setCompleting(false);
  }

  return (
    <main className={selectedBag ? "fixed inset-0 z-50 overflow-y-auto bg-[#080808] px-4 py-5 pb-10 text-white" : "min-h-screen bg-[#080808] px-4 py-5 pb-10 text-white"} role={selectedBag ? "dialog" : undefined} aria-modal={selectedBag ? true : undefined} aria-label={selectedBag ? `${selectedBag.displayName} inspection` : undefined}>
      <div className="mx-auto max-w-xl space-y-5">
        {selectedBag ? (
          <button type="button" onClick={() => setSelectedBagId(null)} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white/60">
            <ArrowLeft className="h-4 w-4" /> All Bags
          </button>
        ) : (
          <Link href="/mobile" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white/60">
            <ArrowLeft className="h-4 w-4" /> Field Actions
          </Link>
        )}
        {!selectedBag ? (
          <>
            <header className="rounded-3xl border border-white/10 bg-[linear-gradient(145deg,#242424,#101010)] p-5">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#ef2b2d]">EMS Operations</p>
              <h1 className="mt-2 text-3xl font-black">EMS Bag Check</h1>
              <p className="mt-2 text-sm leading-6 text-white/55">Choose a bag to start its inspection.</p>
            </header>
            <div className="grid grid-cols-2 gap-3">
              {bags.map((bag) => (
                <button key={bag.id} type="button" onClick={() => setSelectedBagId(bag.id)}
                  className="overflow-hidden rounded-2xl border border-white/12 bg-[#151515] text-left active:scale-[0.99]">
                  <div className="aspect-[4/3] overflow-hidden bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={bagArtwork[bag.bagLabel] || bagArtwork.A} alt="" className="h-full w-full object-cover" />
                  </div>
                  <div className="p-3">
                    <p className="text-base font-black">{bag.displayName}</p>
                    <p className="mt-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#ff6565]">Start Check →</p>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <header className="rounded-3xl border border-white/10 bg-[linear-gradient(145deg,#242424,#101010)] p-5">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#ef2b2d]">Pediatric Bag Checklist</p>
              <h1 className="mt-1 text-3xl font-black">{selectedBag.displayName}</h1>
              <p className="mt-2 text-sm text-white/55">Inspector: {inspectorName}</p>
            </header>
            {sessionError ? <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">{sessionError}</p> : null}
            {saveError ? <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">{saveError}</p> : null}
            {groupedItems.map((group) => (
              <section key={group.sectionName} className="rounded-2xl border border-white/10 bg-[#151515] p-3">
                <h2 className="px-1 py-2 text-sm font-black uppercase tracking-[0.14em] text-white/65">{group.sectionName}</h2>
                <div className="space-y-2">
                  {group.items.map((item) => {
                    const status = progress[item.id];
                    return (
                      <div key={item.id} className={`rounded-xl border p-3 ${status === "checked" ? "border-emerald-500/50 bg-emerald-950/30" : status === "expired" ? "border-red-500/50 bg-red-950/30" : status === "deficiency" ? "border-amber-500/50 bg-amber-950/30" : "border-white/10 bg-[#0d0d0d]"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold leading-5">{item.itemLabel}</p>
                          <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-white/45">{status === "checked" ? "PASS" : status === "expired" ? "EXPIRED" : status === "deficiency" ? "MISSING" : "NOT CHECKED"}</span>
                        </div>
                        <p className="mt-1 text-xs text-white/45">Qty: {item.requiredQuantity ?? "***"}{item.sourceQuantityText ? ` · Source: ${item.sourceQuantityText}` : ""}</p>
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <button type="button" disabled={!sessionId || !!sessionError || savingItemId !== null} onClick={() => void setItemStatus(item, "checked")}
                            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-black text-emerald-200 disabled:opacity-50">
                            <Check className="h-4 w-4" /> PASS
                          </button>
                          <button type="button" disabled={!sessionId || !!sessionError || savingItemId === item.id} onClick={() => void setItemStatus(item, "expired")}
                            className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 text-[11px] font-black text-red-200 disabled:opacity-50">
                            <Clock3 className="h-4 w-4" /> EXPIRED
                          </button>
                          <button type="button" disabled={!sessionId || !!sessionError || savingItemId === item.id} onClick={() => void setItemStatus(item, "deficiency")}
                            className="flex min-h-11 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/10 text-[11px] font-black text-amber-200 disabled:opacity-50">
                            MISSING
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
            {sessionId ? <PediatricParticipantsPanel departmentId={departmentId} sessionId={sessionId}
              currentMemberId={currentMemberId} currentMemberName={inspectorName} initialParticipants={[]}
              availableMembers={availableMembers} /> : null}
            {completeMessage ? <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">{completeMessage}</p> : null}
            <button type="button" disabled={!sessionId || completing || !!sessionError || savingItemId !== null} onClick={() => void completeCheck()}
              className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#ef2b2d] px-4 text-base font-black uppercase tracking-wider text-white disabled:opacity-50">
              {completing ? "Recording Check…" : savingItemId !== null ? "Saving Item…" : "Complete Inspection"}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
