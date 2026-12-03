"use client";

function shouldHideMarkAllPass(apparatusName: string) {
  const normalizedName = apparatusName
    .trim()
    .toLowerCase()
    .replace(/^(unit|engine|truck|tanker|rescue)\s*#?\s*/, "")
    .replace(/\s+/g, " ");
  return new Set(["114", "115", "116", "117", "120", "121", "130", "131", "135", "140", "142", "145", "rofd ranger"]).has(normalizedName);
}

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import GeneratorLogFields from "@/components/apparatus/GeneratorLogFields";
import {
  getChecklistProgress,
  type ApparatusChecklistProgressRow,
  type ApparatusChecklistResultStatus,
} from "@/lib/apparatus/checklist";

type ChecklistItemRow = {
  id: string;
  sectionName: string;
  itemLabel: string;
  isRequired: boolean;
  displayOrder: number;
  miscFireEquipmentId?: string | null;
  pieEquipmentId?: string | null;
  groundLadderId?: string | null;
};

type ChecklistProgressStateRow = ApparatusChecklistProgressRow & {
  note: string | null;
};

type ApparatusChecklistWorkspaceProps = {
  departmentId: string;
  apparatusId: string;
  apparatusName: string;
  currentMemberId: string;
  checklistRequired: boolean;
  returnTo: string;
  items: ChecklistItemRow[];
  progressRows: ChecklistProgressStateRow[];
};

const STATUS_STYLES: Record<ApparatusChecklistResultStatus, string> = {
  checked: "border-emerald-500/50 bg-emerald-500/15 text-emerald-200",
  deficiency: "border-amber-500/50 bg-amber-500/15 text-amber-100",
  not_applicable: "border-sky-500/50 bg-sky-500/15 text-sky-100",
  expired: "border-red-500/50 bg-red-500/15 text-red-100",
  missing: "border-amber-500/50 bg-amber-500/15 text-amber-100",
};

function getNextStatus(current: ApparatusChecklistResultStatus | null): ApparatusChecklistResultStatus {
  if (current === null || current === "not_applicable") return "checked";
  if (current === "checked") return "deficiency";
  return "not_applicable";
}

function getStatusLabel(value: ApparatusChecklistResultStatus | null) {
  if (value === "checked") {
    return "Pass / Checked";
  }

  if (value === "deficiency") {
    return "Deficiency / Failed";
  }

  if (value === "not_applicable") {
    return "Not Applicable";
  }

  if (value === "expired") return "Expired";
  if (value === "missing") return "Missing";
  return "Not Marked";
}

function getNextEmsStatus(current: ApparatusChecklistResultStatus | null): ApparatusChecklistResultStatus {
  if (current === null || current === "missing" || current === "not_applicable") return "checked";
  if (current === "checked") return "expired";
  return "missing";
}

export default function ApparatusChecklistWorkspace({
  departmentId,
  apparatusId,
  apparatusName,
  currentMemberId,
  checklistRequired,
  returnTo,
  items,
  progressRows,
}: ApparatusChecklistWorkspaceProps) {
  const router = useRouter();
  // The compartment-level Pass controls were requested only for the eight newly onboarded Red Oak apparatus.
  const hasRedOakCompartmentPass = departmentId === "82f50d14-216a-4dd1-80f4-58459dc97b97" && (new Set(["120", "121", "130", "131", "135", "140", "145", "rofd ranger"]).has(apparatusName.trim().toLowerCase()) || ["114", "115", "116", "117"].includes(apparatusName.trim()));
  const isRedOakEmsAmbulance = departmentId === "82f50d14-216a-4dd1-80f4-58459dc97b97" && ["114", "115", "116", "117"].includes(apparatusName.trim());
  const [progressState, setProgressState] = useState<ChecklistProgressStateRow[]>(progressRows);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [savingSectionName, setSavingSectionName] = useState<string | null>(null);
  const [isSaturday, setIsSaturday] = useState(false);

  const statusByItemId = useMemo(() => {
    const map = new Map<string, ApparatusChecklistResultStatus>();
    for (const row of progressState) {
      map.set(row.checklistItemId, row.status);
    }
    return map;
  }, [progressState]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, ChecklistItemRow[]>();
    for (const item of items) {
      const key = item.sectionName || "General";
      const current = groups.get(key) ?? [];
      current.push(item);
      groups.set(key, current);
    }

    const orderedGroups = Array.from(groups.entries()).map(([sectionName, sectionItems]) => ({
      sectionName,
      items: sectionItems.sort((left, right) => left.displayOrder - right.displayOrder),
    }));
    if (!isRedOakEmsAmbulance) return orderedGroups;

    return orderedGroups.flatMap((group) => {
      if (!["Inside", "Jump Kit", "Outside"].includes(group.sectionName)) return [group];
      const chunks: typeof orderedGroups = [];
      for (let index = 0; index < group.items.length; index += 12) {
        chunks.push({
          sectionName: `${group.sectionName} compartment ${Math.floor(index / 12) + 1}`,
          items: group.items.slice(index, index + 12),
        });
      }
      return chunks;
    });
  }, [items, isRedOakEmsAmbulance]);

  const progress = useMemo(() => {
    return getChecklistProgress(
      items.map((item) => ({ id: item.id, isRequired: item.isRequired || (isSaturday && item.sectionName.trim().toLowerCase() === "saturday only") })),
      progressState,
    );
  }, [items, progressState]);

  const requiredComplete = progress.requiredCount > 0 && progress.completedRequired >= progress.requiredCount;

  useEffect(() => {
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short" }).format(new Date());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Initialize the local weekday flag once per mounted inspection.
    setIsSaturday(weekday === "Sat");
  }, []);

  async function saveItemStatus(itemId: string, status: ApparatusChecklistResultStatus, note: string | null = null) {
    setSaveError(null);
    setSavingItemId(itemId);

    const payload = {
      department_id: departmentId,
      apparatus_id: apparatusId,
      member_id: currentMemberId,
      checklist_item_id: itemId,
      status,
      note,
    };

    const { data, error } = await supabase
      .from("apparatus_inspection_checklist_progress")
      .upsert(payload, { onConflict: "department_id,apparatus_id,member_id,checklist_item_id" })
      .select("checklist_item_id, status, note")
      .single();

    if (error) {
      setSaveError(error.message || "Unable to save checklist item.");
      setSavingItemId(null);
      return false;
    }

    const nextRow: ChecklistProgressStateRow = {
      checklistItemId:
        typeof data?.checklist_item_id === "string" ? data.checklist_item_id : itemId,
      status: (data?.status as ApparatusChecklistResultStatus) ?? status,
      note: typeof data?.note === "string" ? data.note : null,
    };

    setProgressState((current) => {
      const nextById = new Map(current.map((row) => [row.checklistItemId, row]));
      nextById.set(nextRow.checklistItemId, nextRow);
      return Array.from(nextById.values());
    });

    setSavingItemId(null);
    return true;
  }

  async function markSectionPass(sectionName: string, sectionItems: ChecklistItemRow[]) {
    if (savingItemId !== null || savingSectionName !== null) return;
    const applicableItems = sectionItems.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only"));
    if (applicableItems.length === 0) return;
    setSaveError(null);
    setSavingSectionName(sectionName);
    const alreadyAllPass = applicableItems.every((item) => statusByItemId.get(item.id) === "checked");
    if (alreadyAllPass) {
      const itemIds = applicableItems.map((item) => item.id);
      const { error } = await supabase
        .from("apparatus_inspection_checklist_progress")
        .delete()
        .eq("department_id", departmentId)
        .eq("apparatus_id", apparatusId)
        .eq("member_id", currentMemberId)
        .eq("status", "checked")
        .in("checklist_item_id", itemIds);
      if (error) {
        setSaveError(error.message || `Unable to remove the Pass marks from ${sectionName}. Please retry.`);
        setSavingSectionName(null);
        return;
      }
      setProgressState((current) => current.filter((row) => !itemIds.includes(row.checklistItemId) || row.status !== "checked"));
      setSavingSectionName(null);
      return;
    }
    const results = await Promise.all(applicableItems.map((item) => supabase
      .from("apparatus_inspection_checklist_progress")
      .upsert({ department_id: departmentId, apparatus_id: apparatusId, member_id: currentMemberId, checklist_item_id: item.id, status: "checked", note: null }, { onConflict: "department_id,apparatus_id,member_id,checklist_item_id" })));
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      setSaveError(failed.error.message || `Unable to mark ${sectionName} as passed. Please retry.`);
      setSavingSectionName(null);
      return;
    }
    setProgressState((current) => {
      const nextById = new Map(current.map((row) => [row.checklistItemId, row]));
      for (const item of applicableItems) nextById.set(item.id, { checklistItemId: item.id, status: "checked", note: null });
      return Array.from(nextById.values());
    });
    setSavingSectionName(null);
  }

  async function markAllPass() {
    if (items.length === 0 || savingItemId !== null || savingSectionName !== null) return;
    const applicableItems = items.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only"));
    if (applicableItems.length === 0) return;

    setSaveError(null);
    setSavingItemId("all");
    const allAlreadyPass = applicableItems.every((item) => statusByItemId.get(item.id) === "checked");

    if (allAlreadyPass) {
      const itemIds = applicableItems.map((item) => item.id);
      const { error } = await supabase
        .from("apparatus_inspection_checklist_progress")
        .delete()
        .eq("department_id", departmentId)
        .eq("apparatus_id", apparatusId)
        .eq("member_id", currentMemberId)
        .eq("status", "checked")
        .in("checklist_item_id", itemIds);

      if (error) {
        setSaveError(error.message || "Unable to clear all Pass marks. Please try again.");
      } else {
        setProgressState((current) => current.filter((row) => !itemIds.includes(row.checklistItemId) || row.status !== "checked"));
      }
      setSavingItemId(null);
      return;
    }

    const payload = applicableItems.map((item) => ({
      department_id: departmentId,
      apparatus_id: apparatusId,
      member_id: currentMemberId,
      checklist_item_id: item.id,
      status: "checked" as const,
      note: null,
    }));
    const { data, error } = await supabase
      .from("apparatus_inspection_checklist_progress")
      .upsert(payload, { onConflict: "department_id,apparatus_id,member_id,checklist_item_id" })
      .select("checklist_item_id, status, note");

    if (error) {
      setSaveError(error.message || "Unable to mark all checklist items as Pass. Please try again.");
    } else if (!data || data.length !== applicableItems.length) {
      setSaveError("Not all applicable checklist items were saved. Please try again.");
    } else {
      const savedRows: ChecklistProgressStateRow[] = data.map((row) => ({
        checklistItemId: row.checklist_item_id,
        status: row.status as ApparatusChecklistResultStatus,
        note: row.note,
      }));
      setProgressState((current) => {
        const nextById = new Map(current.map((row) => [row.checklistItemId, row]));
        for (const row of savedRows) nextById.set(row.checklistItemId, row);
        return Array.from(nextById.values());
      });
    }
    setSavingItemId(null);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-3 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-500">Apparatus Check Checklist</p>
          <h1 className="mt-2 text-4xl font-black tracking-tight text-white">{apparatusName}</h1>
          <p className="mt-2 text-sm text-neutral-300">
            Mark each inspection item. Use Deficiency / Failed when an issue is found.
          </p>
        </div>

        <Link
          href={returnTo}
          className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
        >
          Back to Overall Result
        </Link>
      </div>

      <div className="rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-sm leading-relaxed text-neutral-200">
        <p className="font-bold text-white">Inspection acknowledgment</p>
        <p className="mt-1">By marking the checklist items as Pass, you confirm that the apparatus and its listed equipment have been inspected and are in proper working condition and at appropriate operating levels. This includes oil and other fluid levels, fuel, warning and emergency lights, tires, portable equipment, water tanks, SCBA equipment, hose beds, and aerial equipment where applicable. Document any item that is not in proper condition as a deficiency.</p>
      </div>

      <div className="rounded-xl border border-neutral-800 bg-[#2E2E2E] p-3 sm:rounded-2xl sm:p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#1b1b1b] px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">Required Items</p>
            <p className="mt-1 text-2xl font-bold text-white">{progress.requiredCount}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#1b1b1b] px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">Completed Required</p>
            <p className="mt-1 text-2xl font-bold text-white">{progress.completedRequired}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#1b1b1b] px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">Remaining Required</p>
            <p className={`mt-1 text-2xl font-bold ${progress.remainingRequired > 0 ? "text-amber-300" : "text-emerald-300"}`}>
              {progress.remainingRequired}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-[#1b1b1b] px-4 py-3 text-sm text-neutral-200">
          {checklistRequired ? (
            requiredComplete ? (
              <p className="text-emerald-300">Checklist Required is ON. All required checklist items are complete.</p>
            ) : (
              <p className="text-amber-300">
                Checklist Required is ON. Complete all required items before submitting the apparatus inspection.
              </p>
            )
          ) : (
            <p className="text-neutral-300">Checklist Required is OFF. This checklist is optional for final submission.</p>
          )}
        </div>

        {saveError ? (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {saveError}
          </div>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-700 bg-neutral-900/40 p-8 text-center">
          <p className="text-lg font-semibold text-white">No checklist items configured for this apparatus.</p>
          <p className="mt-2 text-sm text-neutral-400">
            Ask an administrator to configure apparatus checklist items.
          </p>
        </div>
      ) : (
        <>
          <div className="flex justify-end">
            {!shouldHideMarkAllPass(apparatusName) ? (
            <button
              type="button"
              disabled={savingItemId !== null || savingSectionName !== null || items.length === 0}
              onClick={markAllPass}
              className="min-h-10 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-bold uppercase tracking-wide text-emerald-100 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {statusByItemId.size > 0 && items.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).every((item) => statusByItemId.get(item.id) === "checked") ? "Clear All Pass" : "Mark All Pass"}
            </button>
            ) : null}
          </div>
          {groupedItems.map((group) => (
          <section key={group.sectionName} className="rounded-2xl border border-neutral-800 bg-[#2E2E2E] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">{!isRedOakEmsAmbulance ? <h2 className="text-xl font-bold text-white">{group.sectionName}</h2> : null}{hasRedOakCompartmentPass ? (<button type="button" disabled={savingItemId !== null || savingSectionName !== null || group.items.every((item) => item.itemLabel.trim().toLowerCase() === "generator log" || (!isSaturday && item.sectionName.trim().toLowerCase() === "saturday only"))} onClick={() => void markSectionPass(group.sectionName, group.items)} className="min-h-9 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-emerald-100 disabled:cursor-not-allowed disabled:opacity-50">{savingSectionName === group.sectionName ? "Saving..." : group.items.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).length > 0 && group.items.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).every((item) => statusByItemId.get(item.id) === "checked") ? "Remove Pass" : isRedOakEmsAmbulance ? "Pass All Compartment" : "Pass Compartment"}</button>) : null}</div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
              {group.items.map((item) => {
                const saturdayOnly = item.sectionName.trim().toLowerCase() === "saturday only";
                const currentStatus = saturdayOnly && !isSaturday ? "not_applicable" : statusByItemId.get(item.id) ?? null;
                const isSaving = savingItemId === item.id;
                const displayStatus = isRedOakEmsAmbulance && currentStatus === "checked" ? "Pass" : getStatusLabel(currentStatus);

                return (
                  <article key={item.id} className="rounded-lg border border-white/10 bg-[#1b1b1b] p-2.5 sm:rounded-xl sm:p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold leading-snug text-white sm:text-base">{item.itemLabel}</p>
                        <p className="mt-1 text-xs uppercase tracking-[0.16em] text-neutral-400">
                          {item.isRequired ? "Required" : "Optional"}
                        </p>
                      </div>

                      <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-semibold text-neutral-200">
                        {displayStatus}
                      </span>
                    </div>

                    {item.itemLabel.trim().toLowerCase() === "generator log" && apparatusName.trim().toLowerCase() === "station generator" ? (
                      <GeneratorLogFields
                        initialNote={progressState.find((row) => row.checklistItemId === item.id)?.note ?? null}
                        saving={isSaving}
                        onSave={(note) => void saveItemStatus(item.id, "checked", note)}
                      />
                    ) : (
                      <button
                        type="button"
                        disabled={isSaving || savingSectionName !== null || savingItemId === "all" || (saturdayOnly && !isSaturday)}
                        aria-label={`${item.itemLabel}: ${displayStatus}. Tap to change status.`}
                        onClick={async () => {
                          const nextStatus = isRedOakEmsAmbulance ? getNextEmsStatus(currentStatus) : getNextStatus(currentStatus);
                          void saveItemStatus(item.id, nextStatus);
                        }}
                        className={`mt-2 min-h-9 w-full rounded-lg border px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 ${currentStatus ? STATUS_STYLES[currentStatus] : "border-white/15 bg-white/[0.03] text-neutral-300"}`}
                      >
                        {currentStatus ? displayStatus : "Tap to Mark"} · Tap to Change
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
          ))}
        </>
      )}

      <div className="flex justify-end pb-2">
        <button
          type="button"
          onClick={() => {
            router.push(returnTo);
            router.refresh();
          }}
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-100 transition hover:bg-red-500/20"
        >
          Return to Overall Inspection
        </button>
      </div>
    </div>
  );
}
