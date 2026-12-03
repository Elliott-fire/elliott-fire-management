"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PediatricParticipantsPanel, { type PediatricParticipant } from "@/components/inventory/PediatricParticipantsPanel";
import EmsContainerReplacementPanel from "@/components/inventory/EmsContainerReplacementPanel";
import type { PediatricTemplateItemRow } from "@/lib/pediatric-bags/data";
import type { DrugBoxRecord } from "@/lib/drug-boxes/data";

type Bag = { id: string; bagLabel: string; displayName: string; items: PediatricTemplateItemRow[]; expiredItems: Array<{ itemLabel: string; expirationDate: string }> };
type Props = {
  departmentId: string;
  currentMemberId: string;
  inspectorName: string;
  bags: Bag[];
  availableMembers: PediatricParticipant[];
  drugBoxes: DrugBoxRecord[];
};

type Status = "checked" | "expired" | "missing";
type Progress = Record<string, Status>;
type OutstandingReplacement = { id: string; inspection_id: string; item_label: string; created_at: string; container_type: string };

const bagArtwork: Record<string, string> = {
  A: "/branding/images/Pediatric%20Bag%20A%20Emergency%20Emblem.png",
  B: "/branding/images/Futuristic%20Pediatric%20Bag%20B%20Emblem.png",
  C: "/branding/images/Industrial%20Pediatric%20Bag%20C%20Emblem.png",
  D: "/branding/images/Industrial%20Pediatric%20bag%20d%20EMS%20Emblem.png",
};

const drugBoxArtwork: Record<string, string> = {
  "114": "/branding/images/Cinematic%20EMS%20Case%20114.png",
  "115": "/branding/images/Futuristic%20Neon%20EMS%20Case%20115.png",
  "116": "/branding/images/High-Tech%20Emergency%20Medical%20Case%20116.png",
  "117": "/branding/images/Neon%20Green%20117%20Emergency%20Medical%20Case.png",
};

export default function MobilePediatricBagCheck({
  departmentId, currentMemberId, inspectorName, bags, availableMembers, drugBoxes,
}: Props) {
  const [selectedBagId, setSelectedBagId] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [savingSectionName, setSavingSectionName] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeMessage, setCompleteMessage] = useState<string | null>(null);
  const [replacementInspectionId, setReplacementInspectionId] = useState<string | null>(null);
  const [outstandingReplacements, setOutstandingReplacements] = useState<OutstandingReplacement[]>([]);

  const selectedBag = bags.find((bag) => bag.id === selectedBagId) ?? null;

  async function loadOutstandingReplacements() {
    const { data, error } = await supabase
      .from("ems_container_replacement_actions")
      .select("id, inspection_id, item_label, created_at, container_type")
      .eq("department_id", departmentId)
      .eq("status", "postponed")
      .not("inspection_id", "is", null)
      .order("created_at", { ascending: false });
    if (!error) setOutstandingReplacements((data ?? []) as OutstandingReplacement[]);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load outstanding follow-ups when the department changes.
    void loadOutstandingReplacements();
  }, [departmentId]);

  useEffect(() => {
    if (!selectedBagId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear stale session state when no bag is selected.
      setSessionId(null);
      setSessionError(null);
      return;
    }
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset item progress before starting the newly selected bag session.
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

  async function markSectionPass(sectionName: string, sectionItems: PediatricTemplateItemRow[]) {
    if (!selectedBag || !sessionId || savingSectionName || savingItemId) return;
    setSaveError(null);
    setSavingSectionName(sectionName);
    const allPass = sectionItems.length > 0 && sectionItems.every((item) => progress[item.id] === "checked");
    if (allPass) {
      const ids = sectionItems.map((item) => item.id);
      const { error } = await supabase.from("pediatric_bag_checklist_progress")
        .delete().eq("department_id", departmentId).eq("pediatric_bag_id", selectedBag.id)
        .eq("member_id", currentMemberId).eq("status", "checked").in("checklist_item_id", ids);
      if (error) setSaveError(error.message || "Unable to remove Pass marks from this section.");
      else setProgress((current) => {
        const next = { ...current };
        for (const id of ids) if (next[id] === "checked") delete next[id];
        return next;
      });
      setSavingSectionName(null);
      return;
    }
    const results = await Promise.all(sectionItems.map((item) => supabase.from("pediatric_bag_checklist_progress").upsert({
      department_id: departmentId, pediatric_bag_id: selectedBag.id, member_id: currentMemberId,
      checklist_item_id: item.id, status: "checked", note: null,
    }, { onConflict: "department_id,pediatric_bag_id,member_id,checklist_item_id" })));
    const failed = results.find((result) => result.error);
    if (failed?.error) setSaveError(failed.error.message || "Unable to mark this section as Pass.");
    else setProgress((current) => ({ ...current, ...Object.fromEntries(sectionItems.map((item) => [item.id, "checked" as const])) }));
    setSavingSectionName(null);
  }

  function cycleItemStatus(item: PediatricTemplateItemRow) {
    const current = progress[item.id] ?? null;
    const next: Status = current === null ? "checked" : current === "checked" ? "expired" : current === "expired" ? "missing" : "checked";
    void setItemStatus(item, next);
  }

  async function completeCheck() {
    if (!selectedBag || !sessionId) return;
    setCompleting(true);
    setCompleteMessage(null);
    const unchecked = selectedBag.items.some((item) => !progress[item.id]);
    const expired = selectedBag.items.some((item) => progress[item.id] === "expired");
    const missing = selectedBag.items.some((item) => progress[item.id] === "missing");
    const unresolved = selectedBag.items.some((item) => item.isRequired && item.requiredQuantity === null);
    const finalStatus = unchecked || expired || missing || unresolved || selectedBag.expiredItems.length > 0 ? "needs_attention" : "ready";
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
    // The completion RPC creates the immutable inspection and stores its ID
    // on the session. Keep the mobile checklist open long enough to handle any
    // expired-item replacement actions generated by the database triggers.
    const { data: completedSession, error: lookupError } = await supabase
      .from("pediatric_bag_checklist_sessions")
      .select("completed_inspection_id")
      .eq("id", resolvedSessionId)
      .maybeSingle();

    if (lookupError || !completedSession?.completed_inspection_id) {
      setCompleteMessage(lookupError?.message || "Inspection saved, but its replacement follow-up could not be opened. You can still find it in inspection history.");
      setCompleting(false);
      return;
    }

    setReplacementInspectionId(completedSession.completed_inspection_id);
    setCompleting(false);
  }

  return (
    <main className={selectedBag ? "fixed inset-0 z-50 overflow-y-auto bg-[#080808] px-4 py-5 pb-10 text-white" : "min-h-screen bg-[#080808] px-4 py-5 pb-10 text-white"} role={selectedBag ? "dialog" : undefined} aria-modal={selectedBag ? true : undefined} aria-label={selectedBag ? `${selectedBag.displayName} inspection` : undefined}>
      <div className="mx-auto max-w-6xl space-y-5">
        {selectedBag ? (
          <button type="button" onClick={() => setSelectedBagId(null)} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white/60">
            <ArrowLeft className="h-4 w-4" /> All Bags
          </button>
        ) : (
          <Link href="/mobile" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white/60">
            <ArrowLeft className="h-4 w-4" /> Field Actions
          </Link>
        )}
        {replacementInspectionId ? (
          <EmsContainerReplacementPanel
            inspectionId={replacementInspectionId}
            title={selectedBag ? selectedBag.displayName : "EMS Bag Inspection"}
            onDone={() => {
              setReplacementInspectionId(null);
              setSelectedBagId(null);
              setSessionId(null);
              void loadOutstandingReplacements();
            }}
          />
        ) : !selectedBag ? (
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
              {drugBoxes.map((box) => (
                <Link key={box.id} href={`/mobile/ems-drug-box/${box.id}`}
                  aria-label={`Open drug box inspection for Squad ${box.squadNumber}`}
                  className="group relative block overflow-hidden rounded-2xl border border-white/12 bg-[#151515] text-left active:scale-[0.99]">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={drugBoxArtwork[box.squadNumber]} alt={`Squad ${box.squadNumber} drug box`} className="h-full w-full object-cover" />
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-10">
                    <p className="text-2xl font-black leading-none text-white">{box.squadNumber}</p>
                    <p className="mt-1 text-[10px] font-black tracking-wide text-white">START INSPECTION</p>
                  </div>
                </Link>
              ))}
            </div>
            {outstandingReplacements.length > 0 ? (
              <section className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-4">
                <p className="text-xs font-black uppercase tracking-[0.16em] text-amber-300">Outstanding Replacements</p>
                <p className="mt-1 text-sm text-white/65">Return to an expired-item follow-up you postponed.</p>
                <div className="mt-3 space-y-2">
                  {outstandingReplacements.map((action) => (
                    <button key={action.id} type="button" onClick={() => setReplacementInspectionId(action.inspection_id)}
                      className="min-h-12 w-full rounded-xl border border-amber-400/25 bg-black/25 px-3 py-3 text-left text-sm font-bold text-white">
                      {action.item_label}
                      <span className="block pt-1 text-xs font-medium text-white/55">
                        {action.container_type === "drug_box" ? "Drug Box" : "Pediatric Bag"} · Inspection {new Date(action.created_at).toLocaleDateString()}
                      </span>
                      <span className="block pt-1 text-xs font-semibold text-amber-200">Open replacement follow-up →</span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : (
          <>
            <header className="rounded-3xl border border-white/10 bg-[linear-gradient(145deg,#242424,#101010)] p-5">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#ef2b2d]">Pediatric Bag Checklist</p>
              <h1 className="mt-1 text-3xl font-black">{selectedBag.displayName}</h1>
              <p className="mt-2 text-sm text-white/55">Inspector: {inspectorName}</p>
            </header>
            {selectedBag.expiredItems.length > 0 ? (
              <section role="alert" className="rounded-2xl border border-red-500/60 bg-red-950/50 p-4">
                <p className="text-base font-black uppercase tracking-wide text-red-200">Expired supplies found</p>
                <p className="mt-1 text-sm text-red-100">{selectedBag.expiredItems.length} linked supply batch{selectedBag.expiredItems.length === 1 ? " is" : "es are"} past its expiration date.</p>
                <ul className="mt-2 space-y-1 text-sm text-red-100/90">
                  {selectedBag.expiredItems.map((entry, index) => (
                    <li key={entry.itemLabel + entry.expirationDate + index}>{entry.itemLabel} — expired {new Date(entry.expirationDate + "T00:00:00").toLocaleDateString()}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            {sessionError ? <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">{sessionError}</p> : null}
            {saveError ? <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">{saveError}</p> : null}
            {groupedItems.map((group) => (
              <section key={group.sectionName} className="rounded-2xl border border-white/10 bg-[#151515] p-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="px-1 py-2 text-sm font-black uppercase tracking-[0.14em] text-white/65">{group.sectionName}</h2>
                  <button type="button" disabled={!sessionId || !!sessionError || !!savingItemId || !!savingSectionName}
                    onClick={() => void markSectionPass(group.sectionName, group.items)}
                    className="min-h-10 shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 text-[10px] font-black uppercase tracking-wide text-emerald-100 disabled:opacity-50">
                    {savingSectionName === group.sectionName ? "Saving..." : group.items.every((item) => progress[item.id] === "checked") ? "Remove Pass" : "Mark All Pass"}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
                  {group.items.map((item) => {
                    const status = progress[item.id];
                    return (
                      <button key={item.id} type="button" disabled={!sessionId || !!sessionError || savingItemId !== null}
                        onClick={() => cycleItemStatus(item)}
                        aria-label={item.itemLabel + ": " + (status === "checked" ? "PASS" : status === "expired" ? "EXPIRED" : status === "missing" ? "MISSING" : "NOT CHECKED") + ". Tap to change status."}
                        className={`w-full rounded-xl border p-3 text-left disabled:opacity-50 ${status === "checked" ? "border-emerald-500/50 bg-emerald-950/30" : status === "expired" ? "border-red-500/50 bg-red-950/30" : status === "missing" ? "border-amber-500/50 bg-amber-950/30" : "border-white/10 bg-[#0d0d0d]"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold leading-5">{item.itemLabel}</p>
                          <span className={`shrink-0 text-[10px] font-black uppercase tracking-wider ${status === "checked" ? "text-emerald-200" : status === "expired" ? "text-red-200" : status === "missing" ? "text-amber-200" : "text-white/45"}`}>{status === "checked" ? "PASS" : status === "expired" ? "EXPIRED" : status === "missing" ? "MISSING" : "TAP TO MARK"}</span>
                        </div>
                        <p className="mt-1 text-xs text-white/45">Qty: {item.requiredQuantity ?? "***"}{item.sourceQuantityText ? " · Source: " + item.sourceQuantityText : ""}</p>
                        <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-white/35">Tap to change status</p>
                      </button>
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
