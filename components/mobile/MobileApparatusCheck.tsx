"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import GeneratorLogFields from "@/components/apparatus/GeneratorLogFields";
import type { ApparatusChecklistResultStatus } from "@/lib/apparatus/checklist";

type ChecklistItem = {
  id: string;
  sectionName: string;
  itemLabel: string;
  isRequired: boolean;
  displayOrder: number;
  miscFireEquipmentId: string | null;
  pieEquipmentId: string | null;
  groundLadderId: string | null;
};

type ProgressRow = {
  checklistItemId: string;
  status: ApparatusChecklistResultStatus;
  note: string | null;
};

type Option = { id: string; name: string };
type Participant = { memberId: string; name: string };

function uniqueParticipants(participants: Participant[]) {
  return Array.from(new Map(participants.map((participant) => [participant.memberId, participant])).values());
}

function participantIds(participants: Participant[]) {
  return uniqueParticipants(participants).map((participant) => participant.memberId).sort().join(",");
}

type MobileApparatusCheckProps = {
  apparatusId: string;
  apparatusName: string;
  departmentId: string;
  memberId: string;
  memberName: string;
  sessionOwnerMemberId: string;
  sessionId: string | null;
  checklistRequired: boolean;
  checklistItems: ChecklistItem[];
  initialProgress: ProgressRow[];
  categories: Option[];
  priorities: Option[];
  openStatusId: string;
  initialCompletedStatus: string | null;
  helperParticipants: Participant[];
  availableHelpers: Participant[];
  memberLookupError: string | null;
};

const resultOptions = [
  { value: "ready", label: "Ready for Service", tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-100" },
  { value: "needs_attention", label: "Ready for Service with Deficiencies", tone: "border-amber-400/50 bg-amber-500/15 text-amber-100" },
  { value: "out_of_service", label: "Out of Service", tone: "border-red-400/50 bg-red-500/15 text-red-100" },
] as const;

const statusOptions: Array<{ value: ApparatusChecklistResultStatus; label: string; tone: string }> = [
  { value: "checked", label: "PASS", tone: "border-emerald-400/60 bg-emerald-500/20 text-emerald-100" },
  { value: "deficiency", label: "DEFICIENCY", tone: "border-amber-400/60 bg-amber-500/20 text-amber-100" },
  { value: "not_applicable", label: "N/A", tone: "border-sky-400/60 bg-sky-500/20 text-sky-100" },
];

export default function MobileApparatusCheck({
  apparatusId,
  apparatusName,
  departmentId,
  memberId,
  memberName,
  sessionOwnerMemberId,
  sessionId,
  checklistRequired,
  checklistItems,
  initialProgress,
  categories,
  priorities,
  openStatusId,
  initialCompletedStatus,
  helperParticipants,
  availableHelpers,
  memberLookupError,
}: MobileApparatusCheckProps) {
  const router = useRouter();
  // Match Red Oak units whether the database stores "135" or a display name such as "Engine 135".
  const normalizedApparatusName = apparatusName.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const isRedOakUnit = (unitNames: string[]) => unitNames.some((unit) => {
    const normalizedUnit = unit.replace(/[^a-z0-9]/g, "");
    return normalizedApparatusName === normalizedUnit || /^\D*\d+$/.test(normalizedApparatusName) && normalizedApparatusName.endsWith(normalizedUnit);
  });
  const isRedOakDepartment = departmentId === "82f50d14-216a-4dd1-80f4-58459dc97b97";
  const hasRedOakCompartmentPass = isRedOakDepartment && isRedOakUnit(["120", "121", "130", "131", "135", "140", "145", "rofd ranger"]);
  const isRedOakEmsAmbulance = isRedOakDepartment && isRedOakUnit(["114", "115", "116", "117"]);
  const isRedOakApparatusDeficiencyWorkflow = isRedOakDepartment && isRedOakUnit(["120", "121", "130", "131", "135", "140", "142", "145", "rofd ranger"]);
  const [progress, setProgress] = useState(new Map(initialProgress.map((row) => [row.checklistItemId, row.status])));
  const getItemStatusLabel = (status: ApparatusChecklistResultStatus | undefined) => status === "checked" ? "Pass" : status === "expired" ? "Expired" : status === "missing" ? "Missing" : status === "deficiency" ? "Deficiency" : status === "not_applicable" ? "N/A" : "Tap to Mark";
  const getNextEmsStatus = (status: ApparatusChecklistResultStatus | undefined): ApparatusChecklistResultStatus => !status || status === "missing" || status === "not_applicable" ? "checked" : status === "checked" ? "expired" : "missing";
  const [selectedResult, setSelectedResult] = useState<string | null>(null);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [currentHelpers, setCurrentHelpers] = useState(() => uniqueParticipants(helperParticipants));
  const [locallyAddedHelperIds, setLocallyAddedHelperIds] = useState<Set<string>>(() => new Set());
  const [locallyRemovedHelpers, setLocallyRemovedHelpers] = useState<Participant[]>([]);
  const [helperSearch, setHelperSearch] = useState("");
  const [helperError, setHelperError] = useState<string | null>(null);
  const [pendingHelperId, setPendingHelperId] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [savingSectionName, setSavingSectionName] = useState<string | null>(null);
  const [isSaturday, setIsSaturday] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDeficiencyOpen, setIsDeficiencyOpen] = useState(false);
  const [reportedDeficiencyItemIds, setReportedDeficiencyItemIds] = useState<Set<string>>(() => new Set());
  const [isLoadingReportedDeficiencies, setIsLoadingReportedDeficiencies] = useState(isRedOakApparatusDeficiencyWorkflow && Boolean(sessionId));
  const [deficiencyItem, setDeficiencyItem] = useState<ChecklistItem | null>(null);
  const [deficiencyDescription, setDeficiencyDescription] = useState("");
  const [deficiencyCategoryId, setDeficiencyCategoryId] = useState(categories[0]?.id ?? "");
  const [deficiencyPriorityId, setDeficiencyPriorityId] = useState(priorities[0]?.id ?? "");
  const [deficiencyPhoto, setDeficiencyPhoto] = useState<File | null>(null);
  const [isSavingDeficiency, setIsSavingDeficiency] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const syncedParticipantPropsRef = useRef({
    sessionId,
    memberId,
    helperIds: participantIds(helperParticipants),
    availableIds: participantIds(availableHelpers),
  });

  const groupedItems = checklistItems.reduce<Map<string, ChecklistItem[]>>((groups, item) => {
    const section = groups.get(item.sectionName || "General") ?? [];
    section.push(item);
    groups.set(item.sectionName || "General", section);
    return groups;
  }, new Map());
  const requiredItems = checklistItems.filter((item) => item.isRequired || (isSaturday && item.sectionName.trim().toLowerCase() === "saturday only"));
  const completedRequired = requiredItems.filter((item) => progress.has(item.id)).length;
  const requiredComplete = !checklistRequired || (requiredItems.length > 0 && completedRequired === requiredItems.length);

  useEffect(() => {
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short" }).format(new Date());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Initialize the local weekday flag once per mounted inspection.
    setIsSaturday(weekday === "Sat");
  }, []);
  const availableMemberOptions = uniqueParticipants([
    ...availableHelpers,
    ...locallyRemovedHelpers,
  ]).filter((helper) => !currentHelpers.some((current) => current.memberId === helper.memberId) && !locallyAddedHelperIds.has(helper.memberId));
  const filteredAvailableHelpers = uniqueParticipants(availableMemberOptions).filter((helper) =>
    helper.name.toLowerCase().includes(helperSearch.trim().toLowerCase()),
  );
  const returnTo = `/mobile/apparatus-checks/${apparatusId}`;
  const unreportedDeficiencyItems = isRedOakApparatusDeficiencyWorkflow
    ? checklistItems.filter((item) => progress.get(item.id) === "deficiency" && !reportedDeficiencyItemIds.has(item.id))
    : [];

  useEffect(() => {
    if (!isRedOakApparatusDeficiencyWorkflow || !sessionId) return;
    let cancelled = false;
    setIsLoadingReportedDeficiencies(true);
    void supabase.from("deficiencies").select("checklist_item_id").eq("check_session_id", sessionId).not("checklist_item_id", "is", null).then(({ data, error: queryError }) => {
      if (cancelled) return;
      if (queryError) {
        setError("Unable to verify which checklist deficiencies have been reported. Refresh and try again.");
        return;
      }
      setReportedDeficiencyItemIds(new Set((data ?? []).map((row) => row.checklist_item_id).filter((id): id is string => typeof id === "string")));
      setIsLoadingReportedDeficiencies(false);
    });
    return () => { cancelled = true; };
  }, [isRedOakApparatusDeficiencyWorkflow, sessionId]);

  useEffect(() => {
    if (pendingHelperId) {
      return;
    }

    const nextSignature = {
      sessionId,
      memberId,
      helperIds: participantIds(helperParticipants),
      availableIds: participantIds(availableHelpers),
    };
    const previousSignature = syncedParticipantPropsRef.current;
    const propsChanged =
      previousSignature.sessionId !== nextSignature.sessionId ||
      previousSignature.memberId !== nextSignature.memberId ||
      previousSignature.helperIds !== nextSignature.helperIds ||
      previousSignature.availableIds !== nextSignature.availableIds;

    if (!propsChanged) {
      return;
    }

    setCurrentHelpers(uniqueParticipants(helperParticipants));
    setLocallyAddedHelperIds(new Set());
    setLocallyRemovedHelpers([]);
    syncedParticipantPropsRef.current = nextSignature;
  }, [availableHelpers, helperParticipants, memberId, pendingHelperId, sessionId]);

  async function saveChecklistStatus(item: ChecklistItem, status: ApparatusChecklistResultStatus, note: string | null = null) {
    setError(null);
    setSavingItemId(item.id);
    const { error: saveError } = await supabase
      .from("apparatus_inspection_checklist_progress")
      .upsert(
        {
          department_id: departmentId,
          apparatus_id: apparatusId,
          member_id: memberId,
          checklist_item_id: item.id,
          status,
          note,
        },
        { onConflict: "department_id,apparatus_id,member_id,checklist_item_id" },
      );
    if (saveError) {
      setError(saveError.message || "Unable to save this checklist item.");
      setSavingItemId(null);
      return;
    }
    setProgress((current) => new Map(current).set(item.id, status));
    setSavingItemId(null);
    if (!isRedOakApparatusDeficiencyWorkflow && status === "deficiency") {
      setDeficiencyItem(item);
      setIsDeficiencyOpen(true);
    }
  }

  async function markSectionPass(sectionName: string, sectionItems: ChecklistItem[]) {
    if (savingItemId !== null || savingSectionName !== null) return;
    const applicableItems = sectionItems.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only"));
    if (applicableItems.length === 0) return;
    setError(null);
    setSavingSectionName(sectionName);
    const alreadyAllPass = applicableItems.every((item) => progress.get(item.id) === "checked");
    if (alreadyAllPass) {
      const itemIds = applicableItems.map((item) => item.id);
      const { error } = await supabase
        .from("apparatus_inspection_checklist_progress")
        .delete()
        .eq("department_id", departmentId)
        .eq("apparatus_id", apparatusId)
        .eq("member_id", memberId)
        .eq("status", "checked")
        .in("checklist_item_id", itemIds);
      if (error) {
        setError(error.message || `Unable to remove the Pass marks from ${sectionName}. Please retry.`);
        setSavingSectionName(null);
        return;
      }
      setProgress((current) => {
        const next = new Map(current);
        for (const item of applicableItems) {
          if (next.get(item.id) === "checked") next.delete(item.id);
        }
        return next;
      });
      setSavingSectionName(null);
      return;
    }
    const results = await Promise.all(applicableItems.map((item) => supabase
      .from("apparatus_inspection_checklist_progress")
      .upsert({ department_id: departmentId, apparatus_id: apparatusId, member_id: memberId, checklist_item_id: item.id, status: "checked", note: null }, { onConflict: "department_id,apparatus_id,member_id,checklist_item_id" })));
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      setError(failed.error.message || `Unable to mark ${sectionName} as passed. Please retry.`);
      setSavingSectionName(null);
      return;
    }
    setProgress((current) => {
      const next = new Map(current);
      for (const item of applicableItems) next.set(item.id, "checked");
      return next;
    });
    setSavingSectionName(null);
  }

  async function markAllPass() {
    if (checklistItems.length === 0 || savingItemId !== null || savingSectionName !== null) return;
    const applicableItems = checklistItems.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only"));
    if (applicableItems.length === 0) return;

    setError(null);
    setSavingItemId("all");
    const allAlreadyPass = applicableItems.every((item) => progress.get(item.id) === "checked");

    if (allAlreadyPass) {
      const itemIds = applicableItems.map((item) => item.id);
      const { error } = await supabase
        .from("apparatus_inspection_checklist_progress")
        .delete()
        .eq("department_id", departmentId)
        .eq("apparatus_id", apparatusId)
        .eq("member_id", memberId)
        .eq("status", "checked")
        .in("checklist_item_id", itemIds);

      if (error) {
        setError(error.message || "Unable to clear all Pass marks. Please try again.");
      } else {
        setProgress((current) => {
          const next = new Map(current);
          for (const itemId of itemIds) {
            if (next.get(itemId) === "checked") next.delete(itemId);
          }
          return next;
        });
      }
      setSavingItemId(null);
      return;
    }

    const payload = applicableItems.map((item) => ({
      department_id: departmentId,
      apparatus_id: apparatusId,
      member_id: memberId,
      checklist_item_id: item.id,
      status: "checked" as const,
      note: null,
    }));
    const { data, error } = await supabase
      .from("apparatus_inspection_checklist_progress")
      .upsert(payload, { onConflict: "department_id,apparatus_id,member_id,checklist_item_id" })
      .select("checklist_item_id, status");

    if (error) {
      setError(error.message || "Unable to mark all checklist items as Pass. Please try again.");
    } else if (!data || data.length !== applicableItems.length) {
      setError("Not all applicable checklist items were saved. Please try again.");
    } else {
      setProgress((current) => {
        const next = new Map(current);
        for (const row of data) next.set(row.checklist_item_id, row.status as ApparatusChecklistResultStatus);
        return next;
      });
    }
    setSavingItemId(null);
  }

  async function updateHelper(member: Participant, action: "add" | "remove") {
    if (!sessionId) return;
    setHelperError(null);
    setPendingHelperId(member.memberId);
    if (action === "add") {
      const { data: authenticatedUser, error: authenticatedUserError } = await supabase.auth.getUser();
      if (
        authenticatedUserError ||
        !authenticatedUser.user?.id ||
        !memberId ||
        sessionOwnerMemberId !== memberId ||
        !(await supabase
          .from("members")
          .select("id")
          .eq("id", sessionOwnerMemberId)
          .eq("auth_user_id", authenticatedUser.user.id)
          .maybeSingle()).data
      ) {
        setHelperError("Your active session changed. Refreshing participant data...");
        setPendingHelperId(null);
        router.refresh();
        return;
      }
    }
    const query = action === "add"
      ? supabase.from("apparatus_check_session_members").upsert(
          [{ session_id: sessionId, department_id: departmentId, member_id: member.memberId, added_by_member_id: sessionOwnerMemberId }],
          { onConflict: "session_id,member_id", ignoreDuplicates: true },
        )
      : supabase.from("apparatus_check_session_members").delete().eq("session_id", sessionId).eq("member_id", member.memberId);
    const { error: helperMutationError } = await query;
    if (helperMutationError) {
      setHelperError(helperMutationError.message || "Unable to update participants.");
    } else if (action === "add") {
      setCurrentHelpers((current) => uniqueParticipants([...current, member]));
      setLocallyAddedHelperIds((current) => new Set(current).add(member.memberId));
      setLocallyRemovedHelpers((current) => current.filter((item) => item.memberId !== member.memberId));
      setHelperSearch("");
    } else {
      setCurrentHelpers((current) => current.filter((item) => item.memberId !== member.memberId));
      setLocallyAddedHelperIds((current) => {
        const next = new Set(current);
        next.delete(member.memberId);
        return next;
      });
      setLocallyRemovedHelpers((current) => uniqueParticipants([...current, member]));
    }
    setPendingHelperId(null);
  }

  async function saveDeficiency() {
    if (!sessionId || !deficiencyDescription.trim() || !deficiencyCategoryId || !deficiencyPriorityId || !openStatusId) {
      setError("Add a description, category, and priority before saving the deficiency.");
      return;
    }
    setIsSavingDeficiency(true);
    setError(null);
    const deficiencyId = crypto.randomUUID();
    let photoPath: string | null = null;
    if (deficiencyPhoto) {
      const safeName = deficiencyPhoto.name.replace(/[^a-zA-Z0-9.-]/g, "_") || "photo.jpg";
      photoPath = `${departmentId}/${deficiencyId}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from("deficiency-photos").upload(photoPath, deficiencyPhoto, { cacheControl: "3600", upsert: false });
      if (uploadError) {
        setError(uploadError.message || "Unable to upload the photo.");
        setIsSavingDeficiency(false);
        return;
      }
    }
    const { error: insertError } = await supabase.from("deficiencies").insert({
      id: deficiencyId,
      department_id: departmentId,
      apparatus_id: apparatusId,
      reported_by: memberId,
      category_id: deficiencyCategoryId,
      priority: deficiencyPriorityId,
      status: openStatusId,
      description: deficiencyDescription.trim(),
      photo_path: photoPath,
      check_session_id: sessionId,
      checklist_item_id: deficiencyItem?.id ?? null,
      misc_fire_equipment_id: deficiencyItem?.miscFireEquipmentId ?? null,
      pie_equipment_id: deficiencyItem?.pieEquipmentId ?? null,
      ground_ladder_id: deficiencyItem?.groundLadderId ?? null,
    });
    if (insertError) {
      setError(insertError.message || "Unable to save the deficiency.");
      setIsSavingDeficiency(false);
      return;
    }
    await supabase.from("deficiency_history").insert({
      deficiency_id: deficiencyId,
      event_type: "Reported",
      event_description: "Deficiency reported during apparatus check.",
      member_id: memberId,
    });
    const reportedItemId = deficiencyItem?.id ?? null;
    if (reportedItemId) setReportedDeficiencyItemIds((current) => new Set(current).add(reportedItemId));
    setDeficiencyDescription("");
    setDeficiencyPhoto(null);
    setIsSavingDeficiency(false);
    if (isRedOakApparatusDeficiencyWorkflow) {
      const nextUnreported = checklistItems.find((item) => progress.get(item.id) === "deficiency" && item.id !== reportedItemId && !reportedDeficiencyItemIds.has(item.id));
      if (nextUnreported) {
        setDeficiencyItem(nextUnreported);
        setIsDeficiencyOpen(true);
      } else {
        setDeficiencyItem(null);
        setIsDeficiencyOpen(false);
      }
    } else {
      setIsDeficiencyOpen(false);
    }
  }

  async function submitCheck() {
    if (!sessionId || !selectedResult || !requiredComplete || (isRedOakApparatusDeficiencyWorkflow && (isLoadingReportedDeficiencies || unreportedDeficiencyItems.length > 0))) return;
    setIsSubmitting(true);
    const { error: submitError } = await supabase.rpc("complete_apparatus_check", {
      p_session_id: sessionId,
      p_final_status: selectedResult,
      p_notes: null,
      p_mileage: null,
      p_engine_hours: null,
    });
    if (submitError) {
      setError(submitError.message || "Unable to complete this apparatus check.");
      setIsSubmitting(false);
      setIsConfirmOpen(false);
      return;
    }
    router.push("/mobile/apparatus-checks");
  }

  if (initialCompletedStatus) {
    return (
      <main className="min-h-screen bg-[#101010] px-4 py-6 text-white sm:px-8">
        <div className="mx-auto max-w-3xl rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Check complete</p>
          <h1 className="mt-3 text-3xl font-black">{apparatusName}</h1>
          <p className="mt-3 text-white/75">This apparatus already has a completed check for today.</p>
          <Link href="/mobile/apparatus-checks" className="mt-8 inline-flex min-h-14 items-center rounded-xl bg-white px-5 text-sm font-black uppercase tracking-wide text-black">Choose another apparatus</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#101010] px-4 pb-8 pt-4 text-white sm:px-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <Link href="/mobile/apparatus-checks" className="inline-flex min-h-12 items-center text-sm font-bold text-white/65">Back to apparatus</Link>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef2b2d]">Operational check</span>
        </div>

        <header className="py-5 sm:flex sm:items-end sm:justify-between sm:gap-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Apparatus</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{apparatusName}</h1>
          </div>
        </header>

        {error ? <div className="mb-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-100">{error}</div> : null}

        <section className="rounded-2xl border border-white/10 bg-[#1b1b1b] p-4 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef2b2d]">Overall result</p>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            {resultOptions.map((option) => (
              <button key={option.value} type="button" onClick={() => setSelectedResult(option.value)} className={`min-h-16 rounded-xl border p-4 text-left text-sm font-black uppercase leading-5 transition active:scale-[0.99] ${selectedResult === option.value ? option.tone : "border-white/15 bg-white/[0.04] text-white/80"}`}>
                {option.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => { const next = unreportedDeficiencyItems[0]; setDeficiencyItem(next ?? null); setIsDeficiencyOpen(true); }} className="mt-4 min-h-12 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 text-sm font-black uppercase tracking-wide text-amber-100">
            {isRedOakApparatusDeficiencyWorkflow && unreportedDeficiencyItems.length ? `Report Deficiency (${unreportedDeficiencyItems.length} remaining)` : "Document a deficiency"}
          </button>
        </section>

        <section className="mt-5 rounded-2xl border border-white/10 bg-[#1b1b1b] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef2b2d]">Inspection checklist</p>
              <h2 className="mt-1 text-2xl font-black">
                {checklistRequired
                  ? `${completedRequired}/${requiredItems.length} required complete`
                  : `${checklistItems.filter((item) => progress.has(item.id)).length}/${checklistItems.length} items reviewed`}
              </h2>
              {!checklistRequired ? <p className="mt-1 text-xs text-white/55">Optional checklist — available to review, but does not block submission.</p> : null}
            </div>
            <button type="button" onClick={() => setIsChecklistOpen((current) => !current)} className="min-h-14 rounded-xl bg-white px-5 text-sm font-black uppercase tracking-wide text-black">
              {isChecklistOpen ? "Close Checklist" : "Review Items"}
            </button>
          </div>
          <div className="mt-3 rounded-xl border border-red-400/20 bg-red-500/[0.06] px-3 py-3 text-sm leading-relaxed text-white/75">
            <p className="font-black text-white">Inspection acknowledgment</p>
            <p className="mt-1">By marking the checklist items as Pass, you confirm that the apparatus and its listed equipment have been inspected and are in proper working condition and at appropriate operating levels. This includes oil and other fluid levels, fuel, warning and emergency lights, tires, portable equipment, water tanks, SCBA equipment, hose beds, and aerial equipment where applicable. Document any item that is not in proper condition as a deficiency.</p>
          </div>
          {checklistRequired && !requiredComplete ? <p className="mt-3 text-sm font-semibold text-amber-200">Complete every required item before submitting.</p> : null}
        </section>

        {isChecklistOpen ? (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div className="lg:col-span-2 flex justify-end">
              <button type="button" disabled={savingItemId !== null || checklistItems.length === 0} onClick={markAllPass} className="min-h-12 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 text-xs font-black uppercase tracking-wide text-emerald-100 disabled:opacity-50">
                {checklistItems.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).length > 0 && checklistItems.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).every((item) => progress.get(item.id) === "checked") ? "Clear All Pass" : "Mark All Pass"}
              </button>
            </div>
          {Array.from(groupedItems.entries()).map(([section, items]) => (
            <section key={section} className="rounded-xl border border-white/10 bg-[#1b1b1b] p-2 sm:p-3">
              <div className="flex items-center justify-between gap-2"><h2 className="text-base font-black sm:text-lg">{section}</h2>{hasRedOakCompartmentPass ? (<button type="button" disabled={savingItemId !== null || savingSectionName !== null || items.every((item) => item.itemLabel.trim().toLowerCase() === "generator log" || (!isSaturday && item.sectionName.trim().toLowerCase() === "saturday only"))} onClick={() => void markSectionPass(section, items)} className="min-h-10 shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 text-[10px] font-black uppercase tracking-wide text-emerald-100 disabled:opacity-50">{savingSectionName === section ? "Saving..." : items.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).length > 0 && items.filter((item) => item.itemLabel.trim().toLowerCase() !== "generator log" && (isSaturday || item.sectionName.trim().toLowerCase() !== "saturday only")).every((item) => progress.get(item.id) === "checked") ? "Remove Pass" : "Pass Compartment"}</button>) : null}</div>
              <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-3">
                {items.sort((left, right) => left.displayOrder - right.displayOrder).map((item) => {
                  const saturdayOnly = item.sectionName.trim().toLowerCase() === "saturday only";
                  const currentStatus = saturdayOnly && !isSaturday ? "not_applicable" : progress.get(item.id);
                  return (
                    <article key={item.id} className="min-w-0 rounded-lg border border-white/10 bg-[#101010] p-2">
                      <div className="flex min-w-0 items-start justify-between gap-1.5">
                        <div>
                          <p className="min-w-0 break-words text-xs font-bold leading-snug sm:text-sm">{item.itemLabel}</p>
                          {item.isRequired ? <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white/45">Required</p> : null}
                        </div>
                        <span className="shrink-0 text-[10px] font-bold uppercase text-white/45">{isRedOakEmsAmbulance ? getItemStatusLabel(currentStatus) : currentStatus === "checked" ? "Pass" : currentStatus === "deficiency" ? "Deficiency" : currentStatus === "missing" ? "Missing" : currentStatus === "not_applicable" ? "N/A" : "Open"}</span>
                      </div>
                      {item.itemLabel.trim().toLowerCase() === "generator log" && apparatusName.trim().toLowerCase() === "station generator" ? (
                        <GeneratorLogFields
                          initialNote={initialProgress.find((row) => row.checklistItemId === item.id)?.note ?? null}
                          saving={savingItemId === item.id}
                          onSave={(note) => void saveChecklistStatus(item, "checked", note)}
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={savingItemId !== null || savingSectionName !== null || (saturdayOnly && !isSaturday)}
                          aria-label={`${item.itemLabel}: ${isRedOakEmsAmbulance ? getItemStatusLabel(currentStatus) : currentStatus === "checked" ? "Pass" : currentStatus === "deficiency" ? "Deficiency" : currentStatus === "missing" ? "Missing" : currentStatus === "not_applicable" ? "Not applicable" : "Not marked"}. Tap to change status.`}
                          onClick={() => {
                            const nextStatus: ApparatusChecklistResultStatus = isRedOakEmsAmbulance
                              ? getNextEmsStatus(currentStatus)
                              : !currentStatus || currentStatus === "not_applicable"
                                ? "checked"
                                : currentStatus === "checked"
                                  ? "deficiency"
                                  : isRedOakApparatusDeficiencyWorkflow && currentStatus === "deficiency"
                                    ? "missing"
                                    : isRedOakApparatusDeficiencyWorkflow && currentStatus === "missing"
                                      ? "checked"
                                      : currentStatus === "deficiency" ? "not_applicable" : "checked";
                            void saveChecklistStatus(item, nextStatus);
                          }}
                          className={`mt-2 min-h-9 w-full rounded-lg border px-1.5 py-1 text-[10px] font-black uppercase leading-tight tracking-wide transition active:scale-[0.99] disabled:opacity-60 sm:px-2 sm:text-xs ${
                            currentStatus === "checked"
                              ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                              : currentStatus === "expired"
                                ? "border-red-400/60 bg-red-500/20 text-red-100"
                                : currentStatus === "missing"
                                  ? "border-amber-400/60 bg-amber-500/20 text-amber-100"
                                  : currentStatus === "deficiency"
                                    ? "border-amber-400/60 bg-amber-500/20 text-amber-100"
                                    : currentStatus === "not_applicable"
                                      ? "border-sky-400/60 bg-sky-500/20 text-sky-100"
                                      : "border-white/15 bg-white/[0.04] text-white/75"
                          }`}
                        >
                          {isRedOakEmsAmbulance ? getItemStatusLabel(currentStatus) : currentStatus === "checked" ? "Pass" : currentStatus === "deficiency" ? "Deficiency" : currentStatus === "missing" ? "Missing" : currentStatus === "not_applicable" ? "Not Applicable" : "Tap to Mark"}
                          {" · Tap to Change"}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
          </div>
        ) : null}

        {sessionId ? (
          <section className="mt-5 rounded-2xl border border-white/10 bg-[#1b1b1b] p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef2b2d]">Participants</p>
                <h2 className="mt-1 text-xl font-black">Completed by {memberName}</h2>
                <p className="mt-1 text-sm text-white/60">{currentHelpers.length > 0 ? `Assisted by ${currentHelpers.map((helper) => helper.name).join(", ")}` : "No helpers added"}</p>
              </div>
              <span className="text-sm font-bold text-white/60">{currentHelpers.length + 1} total</span>
            </div>
            {helperError || memberLookupError ? <p className="mt-3 rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-100">{helperError ?? memberLookupError}</p> : null}
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
              <input value={helperSearch} onChange={(event) => setHelperSearch(event.target.value)} placeholder="Search department members" className="min-h-12 rounded-xl border border-white/15 bg-[#101010] px-4 text-base text-white outline-none" />
              <span className="hidden items-center text-xs text-white/45 sm:flex">Add helpers for participation credit</span>
            </div>
            {availableMemberOptions.length === 0 ? (
              <p className="mt-3 text-sm text-white/60">All available members are already added.</p>
            ) : filteredAvailableHelpers.length === 0 ? (
              <p className="mt-3 text-sm text-white/60">No members match that search.</p>
            ) : (
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                {filteredAvailableHelpers.map((helper) => (
                  <button key={helper.memberId} type="button" disabled={pendingHelperId === helper.memberId} onClick={() => void updateHelper(helper, "add")} className="flex min-h-14 w-full items-center justify-between rounded-xl border border-white/10 bg-[#101010] px-4 text-left text-sm font-bold active:scale-[0.99]">
                    <span>{helper.name}</span>
                    <span className="text-[#ef2b2d]">Add</span>
                  </button>
                ))}
              </div>
            )}
            {currentHelpers.length > 0 ? <div className="mt-3 flex flex-wrap gap-2">{currentHelpers.map((helper) => <button key={helper.memberId} type="button" disabled={pendingHelperId === helper.memberId} onClick={() => void updateHelper(helper, "remove")} className="min-h-11 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm font-bold text-white/80">{helper.name} ×</button>)}</div> : null}
          </section>
        ) : null}
      </div>

      <div className="mt-5 border-t border-white/10 bg-[#111]/95 p-3 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p className="hidden text-sm font-semibold text-white/65 sm:block">{selectedResult ? "Ready to submit when the check is complete." : "Select the overall result."}</p>
          <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            {isRedOakApparatusDeficiencyWorkflow ? <button type="button" onClick={() => { const next = unreportedDeficiencyItems[0]; setDeficiencyItem(next ?? null); setIsDeficiencyOpen(true); }} className="min-h-14 flex-1 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 text-xs font-black uppercase tracking-wide text-amber-100 sm:flex-none">{unreportedDeficiencyItems.length ? `Report Deficiency (${unreportedDeficiencyItems.length})` : "Report Deficiency"}</button> : null}
            <button type="button" disabled={!selectedResult || !requiredComplete || isSubmitting || (isRedOakApparatusDeficiencyWorkflow && (isLoadingReportedDeficiencies || unreportedDeficiencyItems.length > 0))} onClick={() => setIsConfirmOpen(true)} className="min-h-14 flex-1 rounded-xl bg-[#ef2b2d] px-5 text-sm font-black uppercase tracking-wide text-white disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/40 sm:flex-none sm:min-w-64">
              {isSubmitting ? "Submitting..." : isRedOakApparatusDeficiencyWorkflow && isLoadingReportedDeficiencies ? "Checking reports..." : "Complete Check"}
            </button>
          </div>
        </div>
      </div>

      {isDeficiencyOpen ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-6">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-[#202020] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Deficiency report</p><h2 className="mt-1 text-2xl font-black">{deficiencyItem?.itemLabel ?? apparatusName}</h2></div><button type="button" onClick={() => setIsDeficiencyOpen(false)} className="min-h-12 min-w-12 rounded-xl border border-white/15 text-xl text-white/75" aria-label="Close deficiency panel">×</button></div>
            <label className="mt-5 block text-sm font-bold text-white/75">Description<textarea value={deficiencyDescription} onChange={(event) => setDeficiencyDescription(event.target.value)} rows={4} className="mt-2 w-full rounded-xl border border-white/15 bg-[#101010] p-3 text-base text-white outline-none" placeholder="Describe what was found" /></label>
            <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold text-white/75">Category<select value={deficiencyCategoryId} onChange={(event) => setDeficiencyCategoryId(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-[#101010] px-3 text-white">{categories.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label><label className="text-sm font-bold text-white/75">Priority<select value={deficiencyPriorityId} onChange={(event) => setDeficiencyPriorityId(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-[#101010] px-3 text-white">{priorities.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label></div>
            <label className="mt-4 block text-sm font-bold text-white/75">Photo<input type="file" accept="image/*" capture="environment" onChange={(event) => setDeficiencyPhoto(event.target.files?.[0] ?? null)} className="mt-2 block min-h-12 w-full rounded-xl border border-white/15 bg-[#101010] p-3 text-sm text-white/70" /></label>
            <button type="button" disabled={isSavingDeficiency} onClick={() => void saveDeficiency()} className="mt-5 min-h-14 w-full rounded-xl bg-amber-500 px-4 text-sm font-black uppercase tracking-wide text-black disabled:opacity-50">{isSavingDeficiency ? "Saving deficiency..." : "Save deficiency"}</button>
          </div>
        </div>
      ) : null}

      {isConfirmOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"><div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#202020] p-6 shadow-2xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef2b2d]">Confirm inspection</p><h2 className="mt-2 text-2xl font-black">Complete this apparatus check?</h2><p className="mt-4 text-sm leading-6 text-white/75">By completing this inspection, you certify that you have inspected this apparatus according to your department&apos;s inspection procedures. Any deficiencies identified during the inspection have been reported.</p><div className="mt-6 grid gap-3 sm:grid-cols-2"><button type="button" onClick={() => setIsConfirmOpen(false)} className="min-h-14 rounded-xl border border-white/15 px-4 text-sm font-black uppercase text-white/75">Cancel</button><button type="button" onClick={() => void submitCheck()} className="min-h-14 rounded-xl bg-[#ef2b2d] px-4 text-sm font-black uppercase text-white">Yes, complete check</button></div></div></div>
      ) : null}
    </main>
  );
}