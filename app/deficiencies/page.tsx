"use client";

import { Suspense } from "react";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getActiveApparatusOptions } from "@/lib/database";
import { deficiencyReportedOrder } from "@/lib/deficiencies/list-order";
import { supabase } from "@/lib/supabase";
import PageLayout from "@/components/layout/PageLayout";

type Deficiency = {
	id: string;
	deficiency_number: string | null;
	description: string | null;
	location: string | null;
	pie_equipment_id: string | null;
	ems_equipment_id: string | null;
	ppe_item_id: string | null;
	rope_item_id: string | null;
	fire_extinguisher_id: string | null;
	misc_fire_equipment_id: string | null;
	fire_hose_id: string | null;
	scba_cylinder_id: string | null;
	scba_pack_id: string | null;
	pager_id: string | null;
	pie_equipment: {
		equipment_number: string | null;
	} | null;
	ems_equipment: {
		equipment_name: string | null;
	} | null;
	ppe_item: {
		item_name: string | null;
	} | null;
	rope_item: {
		rope_name: string | null;
		rope_identifier: string | null;
	} | null;
	fire_extinguisher: {
		extinguisher_number: string | null;
		extinguisher_type: string | null;
	} | null;
	misc_fire_equipment: {
		equipment_name: string | null;
		asset_number: string | null;
	} | null;
	fire_hose: {
		inventory_number: string | null;
	} | null;
	scba_cylinder: {
		cylinder_number: string | null;
	} | null;
	scba_pack: {
		pack_number: string | null;
	} | null;
	pager: {
		pager_number: string | null;
	} | null;
	apparatus: {
		name: string | null;
	} | null;
	category: {
		name: string | null;
	} | null;
	priority: {
		name: string | null;
	} | null;
	status: {
		name: string | null;
	} | null;
	reported_at: string | null;
};

type SelectOption = {
	id: string;
	label: string;
	value: string;
};

type ApparatusOption = {
	id: string;
	name: string;
};

type DeficiencyStatusOption = {
	id: string;
	name: string;
};

type ReportFormState = {
	categoryId: string;
	priorityId: string;
	apparatusId: string;
	description: string;
	location: string;
	photo: File | null;
};

const initialFormState: ReportFormState = {
	categoryId: "",
	priorityId: "",
	apparatusId: "",
	description: "",
	location: "",
	photo: null,
};

function getRecordString(
	record: Record<string, unknown>,
	keys: string[]
) {
	for (const key of keys) {
		const value = record[key];

		if (typeof value === "string" && value.trim()) {
			return value;
		}
	}

	return "";
}

function normalizeSelectOption(record: Record<string, unknown>): SelectOption {
	const idValue = record.id ?? record.category_id ?? record.priority_id;
	const id = typeof idValue === "string" ? idValue : String(idValue ?? "");
	const label =
		getRecordString(record, [
			"name",
			"label",
			"title",
			"value",
			"category_name",
			"priority_name",
		]) || id;
	const value =
		getRecordString(record, [
			"value",
			"name",
			"label",
			"title",
			"category_name",
			"priority_name",
		]) || label;

	return { id, label, value };
}

function normalizeApparatusOption(record: Record<string, unknown>): ApparatusOption {
	const idValue = record.id;
	const id = typeof idValue === "string" ? idValue : String(idValue ?? "");
	const name =
		getRecordString(record, ["name", "unit", "apparatus_name", "label"]) ||
		id;

	return { id, name };
}

async function resolveCurrentReporter() {
  try {
    const response = await fetch("/api/auth/current-member", { cache: "no-store" });
    const payload = await response.json() as {
      ok?: boolean;
      member?: { id?: unknown; department_id?: unknown };
      department?: { id?: unknown } | null;
    };
    if (!response.ok || payload.ok !== true) return null;

    const memberId = typeof payload.member?.id === "string" ? payload.member.id : "";
    const departmentId =
      typeof payload.member?.department_id === "string"
        ? payload.member.department_id
        : typeof payload.department?.id === "string"
          ? payload.department.id
          : "";

    return memberId && departmentId ? { memberId, departmentId } : null;
  } catch {
    return null;
  }
}

function normalizeDeficiencyRelation(value: unknown): { name: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const nameValue = first.name;
		return {
			name: typeof nameValue === "string" ? nameValue : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const nameValue = relation.name;

		return {
			name: typeof nameValue === "string" ? nameValue : null,
		};
	}

	return null;
}

function normalizeFireExtinguisherRelation(value: unknown): { extinguisher_number: string | null; extinguisher_type: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		return {
			extinguisher_number: typeof first.extinguisher_number === "string" ? first.extinguisher_number : null,
			extinguisher_type: typeof first.extinguisher_type === "string" ? first.extinguisher_type : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		return {
			extinguisher_number: typeof relation.extinguisher_number === "string" ? relation.extinguisher_number : null,
			extinguisher_type: typeof relation.extinguisher_type === "string" ? relation.extinguisher_type : null,
		};
	}

	return null;
}

function normalizePagerRelation(
	value: unknown,
): { pager_number: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const pagerNumber = first.pager_number;
		return {
			pager_number:
				typeof pagerNumber === "string" ? pagerNumber : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const pagerNumber = relation.pager_number;

		return {
			pager_number:
				typeof pagerNumber === "string" ? pagerNumber : null,
		};
	}

	return null;
}

function normalizeFireHoseRelation(
	value: unknown,
): { inventory_number: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const inventoryNumber = first.inventory_number;
		return {
			inventory_number:
				typeof inventoryNumber === "string" ? inventoryNumber : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const inventoryNumber = relation.inventory_number;

		return {
			inventory_number:
				typeof inventoryNumber === "string" ? inventoryNumber : null,
		};
	}

	return null;
}

function normalizeScbaCylinderRelation(
	value: unknown,
): { cylinder_number: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const cylinderNumber = first.cylinder_number;
		return {
			cylinder_number:
				typeof cylinderNumber === "string" ? cylinderNumber : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const cylinderNumber = relation.cylinder_number;

		return {
			cylinder_number:
				typeof cylinderNumber === "string" ? cylinderNumber : null,
		};
	}

	return null;
}

function normalizeScbaPackRelation(
	value: unknown,
): { pack_number: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const packNumber = first.pack_number;
		return {
			pack_number:
				typeof packNumber === "string" ? packNumber : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const packNumber = relation.pack_number;

		return {
			pack_number:
				typeof packNumber === "string" ? packNumber : null,
		};
	}

	return null;
}

function normalizePieEquipmentRelation(
	value: unknown,
): { equipment_number: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const equipmentNumber = first.equipment_number;
		return {
			equipment_number:
				typeof equipmentNumber === "string" ? equipmentNumber : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const equipmentNumber = relation.equipment_number;

		return {
			equipment_number:
				typeof equipmentNumber === "string" ? equipmentNumber : null,
		};
	}

	return null;
}

function normalizeEmsEquipmentRelation(
	value: unknown,
): { equipment_name: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const equipmentName = first.equipment_name;
		return {
			equipment_name:
				typeof equipmentName === "string" ? equipmentName : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const equipmentName = relation.equipment_name;

		return {
			equipment_name:
				typeof equipmentName === "string" ? equipmentName : null,
		};
	}

	return null;
}

function normalizePpeItemRelation(
	value: unknown,
): { item_name: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		const itemName = first.item_name;
		return {
			item_name: typeof itemName === "string" ? itemName : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		const itemName = relation.item_name;

		return {
			item_name: typeof itemName === "string" ? itemName : null,
		};
	}

	return null;
}

function normalizeRopeRelation(
	value: unknown,
): { rope_name: string | null; rope_identifier: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		return {
			rope_name: typeof first.rope_name === "string" ? first.rope_name : null,
			rope_identifier: typeof first.rope_identifier === "string" ? first.rope_identifier : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		return {
			rope_name: typeof relation.rope_name === "string" ? relation.rope_name : null,
			rope_identifier: typeof relation.rope_identifier === "string" ? relation.rope_identifier : null,
		};
	}

	return null;
}

function normalizeMiscFireEquipmentRelation(
	value: unknown,
): { equipment_name: string | null; asset_number: string | null } | null {
	if (Array.isArray(value)) {
		const first = value[0] as Record<string, unknown> | undefined;
		if (!first) {
			return null;
		}

		return {
			equipment_name: typeof first.equipment_name === "string" ? first.equipment_name : null,
			asset_number: typeof first.asset_number === "string" ? first.asset_number : null,
		};
	}

	if (value && typeof value === "object") {
		const relation = value as Record<string, unknown>;
		return {
			equipment_name: typeof relation.equipment_name === "string" ? relation.equipment_name : null,
			asset_number: typeof relation.asset_number === "string" ? relation.asset_number : null,
		};
	}

	return null;
}

function normalizeDeficienciesData(data: unknown[] | null): Deficiency[] {
	return (data ?? []).map((record) => {
		const row = record as Record<string, unknown>;
		const idValue = row.id;
		const pieEquipmentIdValue = row.pie_equipment_id;
		const emsEquipmentIdValue = row.ems_equipment_id;
		const ppeItemIdValue = row.ppe_item_id;
		const ropeItemIdValue = row.rope_item_id;
		const fireExtinguisherIdValue = row.fire_extinguisher_id;
		const miscFireEquipmentIdValue = row.misc_fire_equipment_id;
		const fireHoseIdValue = row.fire_hose_id;
		const scbaCylinderIdValue = row.scba_cylinder_id;
		const scbaPackIdValue = row.scba_pack_id;
		const pagerIdValue = row.pager_id;

		return {
			id: typeof idValue === "string" ? idValue : String(idValue ?? ""),
			deficiency_number:
				typeof row.deficiency_number === "string" ? row.deficiency_number : null,
			description: typeof row.description === "string" ? row.description : null,
			location: typeof row.location === "string" ? row.location : null,
			pie_equipment_id: typeof pieEquipmentIdValue === "string" ? pieEquipmentIdValue : null,
			ems_equipment_id: typeof emsEquipmentIdValue === "string" ? emsEquipmentIdValue : null,
			ppe_item_id: typeof ppeItemIdValue === "string" ? ppeItemIdValue : null,
			rope_item_id: typeof ropeItemIdValue === "string" ? ropeItemIdValue : null,
			fire_extinguisher_id:
				typeof fireExtinguisherIdValue === "string" ? fireExtinguisherIdValue : null,
			misc_fire_equipment_id:
				typeof miscFireEquipmentIdValue === "string" ? miscFireEquipmentIdValue : null,
			fire_hose_id: typeof fireHoseIdValue === "string" ? fireHoseIdValue : null,
			scba_cylinder_id:
				typeof scbaCylinderIdValue === "string" ? scbaCylinderIdValue : null,
			scba_pack_id:
				typeof scbaPackIdValue === "string" ? scbaPackIdValue : null,
			pager_id: typeof pagerIdValue === "string" ? pagerIdValue : null,
			pie_equipment: normalizePieEquipmentRelation(row.pie_equipment),
			ems_equipment: normalizeEmsEquipmentRelation(row.ems_equipment),
			ppe_item: normalizePpeItemRelation(row.ppe_item),
			rope_item: normalizeRopeRelation(row.rope_item),
			fire_extinguisher: normalizeFireExtinguisherRelation(row.fire_extinguisher),
			misc_fire_equipment: normalizeMiscFireEquipmentRelation(row.misc_fire_equipment),
			fire_hose: normalizeFireHoseRelation(row.fire_hose),
			scba_cylinder: normalizeScbaCylinderRelation(row.scba_cylinder),
			scba_pack: normalizeScbaPackRelation(row.scba_pack),
			pager: normalizePagerRelation(row.pager),
			apparatus: normalizeDeficiencyRelation(row.apparatus),
			category: normalizeDeficiencyRelation(row.category),
			priority: normalizeDeficiencyRelation(row.priority),
			status: normalizeDeficiencyRelation(row.status),
			reported_at: typeof row.reported_at === "string" ? row.reported_at : null,
		};
	});
}

function getDeficiencyEquipmentCategoryLabel(deficiency: Deficiency) {
	if (deficiency.fire_hose_id) {
		return "Fire Hose";
	}

	if (deficiency.scba_cylinder_id) {
		return "SCBA Cylinder";
	}

	if (deficiency.scba_pack_id) {
		return "SCBA Pack";
	}

	if (deficiency.pager_id) {
		return "Pager";
	}

	if (deficiency.pie_equipment_id) {
		return "PIE Equipment";
	}

	if (deficiency.ems_equipment_id) {
		return "EMS Equipment";
	}

	if (deficiency.ppe_item_id) {
		return "PPE";
	}

	if (deficiency.rope_item_id) {
		return "Rope";
	}

	if (deficiency.fire_extinguisher_id) {
		return "Fire Extinguisher";
	}

	if (deficiency.misc_fire_equipment_id) {
		return "Miscellaneous Fire Equipment";
	}

	return deficiency.category?.name ?? "Uncategorized";
}

type DeficiencyStatusFilter = "all" | "open" | "in progress" | "resolved";

async function fetchDeficiencies(departmentId: string) {
	if (!departmentId) {
		return { data: null, error: new Error("Active department could not be verified.") };
	}

	const result = await supabase
		.from("deficiencies")
		.select(
			"id, deficiency_number, description, reported_at, fire_hose_id, scba_cylinder_id, scba_pack_id, pager_id, pie_equipment_id, ems_equipment_id, ppe_item_id, rope_item_id, fire_extinguisher_id, misc_fire_equipment_id, fire_hose:fire_hose_id(inventory_number), scba_cylinder:scba_cylinder_id(cylinder_number), scba_pack:scba_pack_id(pack_number), pager:pager_id(pager_number), pie_equipment:pie_equipment_id(equipment_number), ems_equipment:ems_equipment_id(equipment_name), ppe_item:ppe_item_id(item_name), rope_item:rope_item_id(rope_name, rope_identifier), fire_extinguisher:fire_extinguisher_id(extinguisher_number, extinguisher_type), misc_fire_equipment:misc_fire_equipment_id(equipment_name, asset_number), category:deficiency_categories!fk_deficiencies_category(name), priority:deficiency_priorities!fk_deficiencies_priority(name), status:deficiency_statuses!fk_deficiencies_status(name), apparatus:apparatus!fk_deficiencies_apparatus(name)"
		)
		.eq("department_id", departmentId)
		.order("reported_at", deficiencyReportedOrder);

	if (result.error) {
		console.error("fetchDeficiencies error message:", result.error.message);
		console.error("fetchDeficiencies error details:", result.error.details);
		console.error("fetchDeficiencies error hint:", result.error.hint);
		console.error("fetchDeficiencies error code:", result.error.code);
		console.error("fetchDeficiencies full error:", result.error);
	}

	return result;
}

async function fetchModalOptions() {
  const [categoriesResult, prioritiesResult, activeApparatusOptions] = await Promise.all([
		supabase.from("deficiency_categories").select("*").order("display_order"),
		supabase.from("deficiency_priorities").select("*").order("display_order"),
		getActiveApparatusOptions(),
	]);

	return {
		categoriesResult,
		prioritiesResult,
		activeApparatusOptions,
	};
}

async function fetchDeficiencyStatuses() {
	return supabase
		.from("deficiency_statuses")
		.select("*")
		.order("display_order");
}

function formatReportedDate(value: string | null) {
	if (!value) {
		return "Not reported";
	}

	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return value;
	}

	return date.toLocaleDateString("en-US", {
		month: "short",
		day: "2-digit",
		year: "numeric",
	});
}

function getStatusBadgeClasses(status: string) {
	const normalizedStatus = status.trim().toLowerCase();

	if (normalizedStatus === "open") {
		return "bg-red-500/20 text-red-200";
	}

	if (normalizedStatus === "in progress") {
		return "bg-amber-400/25 text-amber-100";
	}

	if (normalizedStatus === "resolved") {
		return "bg-emerald-500/20 text-emerald-200";
	}

	return "bg-zinc-500/20 text-zinc-200";
}

function getPriorityBadgeClasses(priority: string) {
	const normalizedPriority = priority.trim().toLowerCase();

	if (normalizedPriority === "critical") {
		return "bg-red-500/20 text-red-200";
	}

	if (normalizedPriority === "high") {
		return "bg-orange-500/20 text-orange-200";
	}

	if (normalizedPriority === "medium") {
		return "bg-amber-400/25 text-amber-100";
	}

	if (normalizedPriority === "low") {
		return "bg-blue-500/20 text-blue-200";
	}

	if (normalizedPriority === "informational") {
		return "bg-zinc-500/20 text-zinc-200";
	}

	return "bg-zinc-500/20 text-zinc-200";
}

function DeficienciesPageContent() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const returnToParam = searchParams.get("returnTo");
	const apparatusIdParam = searchParams.get("apparatusId");
	const safeReturnTo =
		typeof returnToParam === "string" && returnToParam.startsWith("/")
			? returnToParam
			: null;
	const hasInspectionReturnTarget = Boolean(safeReturnTo);
	const [deficiencies, setDeficiencies] = useState<Deficiency[]>([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [statusFilter, setStatusFilter] = useState<DeficiencyStatusFilter>("all");
	const [isLoading, setIsLoading] = useState(true);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [isModalOpen, setIsModalOpen] = useState(false);
	const [categories, setCategories] = useState<SelectOption[]>([]);
	const [priorities, setPriorities] = useState<SelectOption[]>([]);
	const [apparatusOptions, setApparatusOptions] = useState<ApparatusOption[]>([]);
	const [openStatusId, setOpenStatusId] = useState("");
	const [isOptionsLoading, setIsOptionsLoading] = useState(false);
	const [optionsErrorMessage, setOptionsErrorMessage] = useState<string | null>(null);
	const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [formState, setFormState] = useState<ReportFormState>(initialFormState);
	const [hasAutoOpenedFromReturnTarget, setHasAutoOpenedFromReturnTarget] = useState(false);

	function buildReportDeficiencyHref() {
		const params = new URLSearchParams();

		if (safeReturnTo) {
			params.set("returnTo", safeReturnTo);
		}

		if (apparatusIdParam) {
			params.set("apparatusId", apparatusIdParam);
		}

		const query = params.toString();
		return query ? `/deficiencies/report?${query}` : "/deficiencies/report";
	}

	const filteredDeficiencies = useMemo(() => {
		const normalizedSearch = searchQuery.trim().toLowerCase();

		return deficiencies.filter((deficiency) => {
			const statusName = (deficiency.status?.name ?? "").trim().toLowerCase();
			const statusMatches =
				statusFilter === "all" || statusName === statusFilter;

			if (!statusMatches) {
				return false;
			}

			if (!normalizedSearch) {
				return true;
			}

			const searchableFields = [
				deficiency.deficiency_number ?? "",
				getDeficiencyEquipmentCategoryLabel(deficiency),
				deficiency.apparatus?.name ?? "",
				deficiency.ppe_item?.item_name ?? "",
				deficiency.ems_equipment?.equipment_name ?? "",
				deficiency.fire_hose?.inventory_number ?? "",
				deficiency.scba_cylinder?.cylinder_number ?? "",
				deficiency.scba_pack?.pack_number ?? "",
				deficiency.pager?.pager_number ?? "",
				deficiency.description ?? "",
				deficiency.location ?? "",
			];

			return searchableFields.some((field) =>
				field.toLowerCase().includes(normalizedSearch)
			);
		});
	}, [deficiencies, searchQuery, statusFilter]);

	useEffect(() => {
		let isMounted = true;

		async function loadDeficiencyStatuses() {
			const { data, error } = await fetchDeficiencyStatuses();

			if (!isMounted) {
				return;
			}

			if (error) {
				console.error("Failed to load deficiency statuses:", error);
				return;
			}

			const statuses: DeficiencyStatusOption[] = (data ?? []).map((record) => {
				const statusRecord = record as Record<string, unknown>;
				const idValue = statusRecord.id;
				const id =
					typeof idValue === "string" ? idValue : String(idValue ?? "");
				const name =
					getRecordString(statusRecord, ["name", "label", "title", "value"]) ||
					id;

				return { id, name };
			});

			const { data: directQueryOpenStatus, error: openStatusError } = await supabase
				.from("deficiency_statuses")
				.select("id, name")
				.eq("name", "Open")
				.maybeSingle();

			if (openStatusError) {
				console.error("Failed querying Open status directly:", openStatusError);
				return;
			}

			const normalizedLookupOpenStatus = statuses.find(
				(status) => status.name.trim().toLowerCase() === "open"
			);

			const resolvedOpenStatusId =
				typeof directQueryOpenStatus?.id === "string" && directQueryOpenStatus.id
					? directQueryOpenStatus.id
					: normalizedLookupOpenStatus?.id;

			if (!resolvedOpenStatusId) {
				console.error('Unable to find "Open" record in deficiency_statuses.');
				return;
			}

			setOpenStatusId(resolvedOpenStatusId);
		}

		loadDeficiencyStatuses();

		return () => {
			isMounted = false;
		};
	}, []);

	async function reloadDeficiencies() {
		setIsLoading(true);
		setErrorMessage(null);

		const reporter = await resolveCurrentReporter();
		if (!reporter) {
			setErrorMessage("Unable to verify the active department. Please switch departments and try again.");
			setDeficiencies([]);
			setIsLoading(false);
			return;
		}

		const { data, error } = await fetchDeficiencies(reporter.departmentId);

		if (error) {
			console.error("Code:", error.code);
			console.error("Message:", error.message);
			console.error("Details:", error.details);
			console.error("Hint:", error.hint);
		}

		if (error) {
			setErrorMessage("Unable to load deficiencies right now.");
			setDeficiencies([]);
			setIsLoading(false);
			return;
		}

		setDeficiencies(normalizeDeficienciesData(data as unknown[] | null));
		setIsLoading(false);
	}

	function closeModal() {
		setIsModalOpen(false);
		setSubmitErrorMessage(null);
		setOptionsErrorMessage(null);
		setFormState(initialFormState);
	}

	function openModal() {
		setSubmitErrorMessage(null);
		setOptionsErrorMessage(null);
		if (apparatusIdParam) {
			setFormState((current) => ({
				...current,
				apparatusId: current.apparatusId || apparatusIdParam,
			}));
		}
		setIsModalOpen(true);
	}

	useEffect(() => {
		if (!hasInspectionReturnTarget || hasAutoOpenedFromReturnTarget || isModalOpen) {
			return;
		}

		router.push(buildReportDeficiencyHref());
		setHasAutoOpenedFromReturnTarget(true);
	}, [
		hasAutoOpenedFromReturnTarget,
		hasInspectionReturnTarget,
		isModalOpen,
		router,
		safeReturnTo,
		apparatusIdParam,
	]);

	useEffect(() => {
		let isMounted = true;

		async function loadDeficiencies() {
			setIsLoading(true);
			setErrorMessage(null);

			const reporter = await resolveCurrentReporter();
			if (!reporter) {
				if (isMounted) {
					setErrorMessage("Unable to verify the active department. Please switch departments and try again.");
					setDeficiencies([]);
					setIsLoading(false);
				}
				return;
			}

			const { data, error } = await fetchDeficiencies(reporter.departmentId);

			if (error) {
				console.error("Code:", error.code);
				console.error("Message:", error.message);
				console.error("Details:", error.details);
				console.error("Hint:", error.hint);
			}

			if (!isMounted) {
				return;
			}

			if (error) {
				setErrorMessage("Unable to load deficiencies right now.");
				setDeficiencies([]);
				setIsLoading(false);
				return;
			}

			setDeficiencies(normalizeDeficienciesData(data as unknown[] | null));
			setIsLoading(false);
		}

		loadDeficiencies();

		return () => {
			isMounted = false;
		};
	}, []);

	useEffect(() => {
		if (!isModalOpen) {
			return;
		}

		let isMounted = true;

		async function loadModalOptions() {
			setIsOptionsLoading(true);
			setOptionsErrorMessage(null);

			const { categoriesResult, prioritiesResult, activeApparatusOptions } =
				await fetchModalOptions();

			if (!isMounted) {
				return;
			}

			if (
				categoriesResult.error ||
				prioritiesResult.error
			) {
				setOptionsErrorMessage(
					categoriesResult.error?.message ||
						prioritiesResult.error?.message ||
						"Unable to load form options."
				);
				setIsOptionsLoading(false);
				return;
			}

			setCategories(
				(categoriesResult.data ?? []).map((record) =>
					normalizeSelectOption(record as Record<string, unknown>)
				)
			);
			setPriorities(
				(prioritiesResult.data ?? []).map((record) =>
					normalizeSelectOption(record as Record<string, unknown>)
				)
			);
			setApparatusOptions(
				activeApparatusOptions.map((record) =>
					normalizeApparatusOption(record as unknown as Record<string, unknown>)
				)
			);

			if (apparatusIdParam) {
				setFormState((current) => ({
					...current,
					apparatusId: current.apparatusId || apparatusIdParam,
				}));
			}
			setIsOptionsLoading(false);
		}

		loadModalOptions();

		return () => {
			isMounted = false;
		};
	}, [isModalOpen, apparatusIdParam]);

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();

		const reporter = await resolveCurrentReporter();
		if (!reporter) {
			setSubmitErrorMessage("Unable to determine your Redline HQ member identity.");
			return;
		}

		if (
			!formState.categoryId ||
			!formState.priorityId ||
			!formState.apparatusId ||
			!openStatusId ||
			!formState.description.trim()
		) {
			setSubmitErrorMessage("Complete all required fields before submitting.");
			return;
		}

		setIsSubmitting(true);
		setSubmitErrorMessage(null);

		const deficiencyId = crypto.randomUUID();
		let uploadedPhotoPath: string | null = null;

		if (formState.photo) {
			const originalName = formState.photo.name || "photo.jpg";
			const sanitizedName = originalName.replace(/[^a-zA-Z0-9.-]/g, "_");
			const photoPath = `${reporter.departmentId}/${deficiencyId}/${Date.now()}-${sanitizedName}`;

			const { error: uploadError } = await supabase.storage
				.from("deficiency-photos")
				.upload(photoPath, formState.photo, {
					cacheControl: "3600",
					upsert: false,
				});

			if (uploadError) {
				console.error("Deficiency photo upload error:", uploadError);
			} else {
				uploadedPhotoPath = photoPath;
			}
		}

		const now = new Date().toISOString();
		const payload = {
			id: deficiencyId,
			category_id: formState.categoryId,
			priority: formState.priorityId,
			apparatus_id: formState.apparatusId,
			description: formState.description.trim(),
			location: formState.location.trim() || null,
			reported_at: now,
			created_at: now,
			status: openStatusId,
			photo_path: uploadedPhotoPath,
			reported_by: reporter.memberId,
		};

		let insertResult;

		try {
			insertResult = await supabase
				.from("deficiencies")
				.insert(payload)
				.select("id")
				.single();
		} catch (insertException) {
			console.error("INSERT threw exception (full):", insertException);
			throw insertException;
		}

		const { error } = insertResult;

		if (error) {
			console.error("error.code:", error.code);
			console.error("error.message:", error.message);
			console.error("error.details:", error.details);
			console.error("error.hint:", error.hint);
			console.error("error.fullJson:", JSON.stringify(error, null, 2));
			setSubmitErrorMessage("Unable to submit deficiency right now.");
			setIsSubmitting(false);
			return;
		}

		const insertedDeficiencyId =
			typeof insertResult.data?.id === "string" ? insertResult.data.id : deficiencyId;

		if (insertedDeficiencyId) {
			const { error: historyError } = await supabase
				.from("deficiency_history")
				.insert({
					deficiency_id: insertedDeficiencyId,
					event_type: "Reported",
					event_description: "Deficiency reported.",
					member_id: reporter.memberId,
				});

			if (historyError) {
				console.error("Deficiency history insert full error:", historyError);
			}
		} else {
			console.error(
				"Deficiency history insert skipped: inserted deficiency id missing.",
				insertResult.data
			);
		}

		if (safeReturnTo) {
			setIsSubmitting(false);
			router.push(safeReturnTo);
			return;
		}

		await reloadDeficiencies();
		closeModal();
		setIsSubmitting(false);
	}

	return (
		<PageLayout
			environmentBackgroundUrl="/branding/images/Deficencypage.png"
			environmentBackgroundPosition="left center"
		>
			<main className="min-h-screen bg-transparent px-6 py-10 text-white">
				<div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
				<div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
					<div>
						<p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-red-500">
							Operations
						</p>

						<h1
							className="mt-2 text-[2.25rem] font-[700] leading-none tracking-[-0.06em] text-white"
							style={{ fontFamily: '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif' }}
						>
							Deficiencies
						</h1>

						<p className="mt-3 max-w-2xl text-lg text-neutral-400">
							Track critical apparatus and equipment issues before they affect readiness.
						</p>
					</div>

					<button
						type="button"
						onClick={() => router.push(buildReportDeficiencyHref())}
						className="inline-flex items-center justify-center rounded-xl border border-red-500/30 bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_rgba(184,18,18,0.25)] transition hover:bg-red-500"
					>
						Report Deficiency
					</button>
				</div>

				<div className="rounded-2xl border border-white/10 bg-[#111111] px-5 py-4 shadow-[0_14px_34px_rgba(0,0,0,0.25)]">
					<div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
						<div className="w-full lg:max-w-lg">
							<label htmlFor="deficiency-search" className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
								Search Active Deficiencies
							</label>
							<input
								id="deficiency-search"
								type="text"
								value={searchQuery}
								onChange={(event) => setSearchQuery(event.target.value)}
								placeholder="Search by deficiency #, apparatus, description, or location"
								className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/50"
							/>
						</div>

						<div className="flex flex-wrap gap-2">
							{([
								{ key: "all", label: "All" },
								{ key: "open", label: "Open" },
								{ key: "in progress", label: "In Progress" },
								{ key: "resolved", label: "Resolved" },
							] as Array<{ key: DeficiencyStatusFilter; label: string }>).map((filter) => {
								const isActive = statusFilter === filter.key;

								return (
									<button
										key={filter.key}
										type="button"
										onClick={() => setStatusFilter(filter.key)}
										className={`rounded-xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
											isActive
												? "border-red-500/60 bg-red-500/20 text-red-100"
												: "border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]"
										}`}
									>
										{filter.label}
									</button>
								);
							})}
						</div>
					</div>
				</div>

				<div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111111] shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
					<div className="border-b border-white/10 px-6 py-4">
						<h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-300">
							Active Log
						</h2>
					</div>

					{isLoading ? (
						<div className="px-6 py-10 text-sm text-zinc-400">Loading deficiencies...</div>
					) : errorMessage ? (
						<div className="px-6 py-10 text-sm text-red-300">{errorMessage}</div>
					) : filteredDeficiencies.length === 0 ? (
						<div className="px-6 py-10 text-sm text-zinc-400">No deficiencies found.</div>
					) : (
						<div className="max-h-[calc(3.5rem+8*3.75rem)] overflow-x-auto overflow-y-auto">
							<table className="min-w-full divide-y divide-white/10 text-sm">
								<thead className="bg-[#0d0d0d] text-left text-xs font-semibold uppercase tracking-[0.18em] text-zinc-400">
									<tr>
										<th className="px-6 py-4">Deficiency #</th>
										<th className="px-6 py-4">Apparatus</th>
										<th className="px-6 py-4">Category</th>
										<th className="px-6 py-4">Description</th>
										<th className="px-6 py-4">Priority</th>
										<th className="px-6 py-4">Status</th>
										<th className="px-6 py-4">Reported</th>
									</tr>
								</thead>

								<tbody className="divide-y divide-white/5">
									{filteredDeficiencies.map((deficiency) => (
										<tr
											key={deficiency.id}
											onClick={() => router.push(`/operations/deficiencies/${deficiency.id}`)}
											className="transition hover:bg-white/[0.03] cursor-pointer"
										>
											<td className="px-6 py-4 font-semibold text-white">
												{deficiency.deficiency_number ?? "Unassigned"}
											</td>
											<td className="px-6 py-4 text-zinc-300">
														{deficiency.apparatus?.name ? (
															deficiency.apparatus.name
														) : deficiency.fire_hose_id ? (
															<div>
																<p>Station Supply</p>
																<p>Fire Hose - {deficiency.fire_hose?.inventory_number ?? "Unknown"}</p>
															</div>
														) : deficiency.scba_cylinder_id ? (
															<div>
																<p>Station Supply</p>
																<p>
																	SCBA Cylinder - {deficiency.scba_cylinder?.cylinder_number ?? "Unknown"}
																</p>
															</div>
														) : deficiency.scba_pack_id ? (
															<div>
																<p>Station Supply</p>
																<p>
																	SCBA Pack - {deficiency.scba_pack?.pack_number ?? "Unknown"}
																</p>
															</div>
														) : deficiency.pager_id ? (
															<div>
																<p>
																	Pager - {deficiency.pager?.pager_number ?? "Unknown"}
																</p>
															</div>
																		) : deficiency.ems_equipment_id ? (
																			<div>
																				<p>Station Supply</p>
																				<p>
																					EMS Equipment - {deficiency.ems_equipment?.equipment_name ?? "Unknown"}
																				</p>
																			</div>
																			) : deficiency.ppe_item_id ? (
																				<div>
																					<p>Station Supply</p>
																					<p>
																						PPE - {deficiency.ppe_item?.item_name ?? "Unknown"}
																					</p>
																				</div>
																			) : deficiency.rope_item_id ? (
																				<div>
																					<p>Station Supply</p>
																					<p>
																						Rope - {deficiency.rope_item?.rope_name ?? deficiency.rope_item?.rope_identifier ?? "Unknown"}
																					</p>
																				</div>
																		) : deficiency.fire_extinguisher_id ? (
																			<div>
																				<p>Station Supply</p>
																				<p>
																					Fire Extinguisher - {deficiency.fire_extinguisher?.extinguisher_number ?? "Unknown"}
																				</p>
																			</div>
																		) : deficiency.misc_fire_equipment_id ? (
																			<div>
																				<p>Station Supply</p>
																				<p>
																					Misc Fire Equipment - {deficiency.misc_fire_equipment?.equipment_name ?? "Unknown"}
																				</p>
																			</div>
														) : (
															"Unknown Apparatus"
														)}
											</td>
													<td className="px-6 py-4 text-zinc-300">
														{getDeficiencyEquipmentCategoryLabel(deficiency)}
													</td>
											<td className="px-6 py-4 text-zinc-300">
												{deficiency.description ?? "No description provided."}
											</td>
											<td className="px-6 py-4 text-zinc-300">
												{(() => {
													const priorityName = deficiency.priority?.name ?? "Not set";

													return (
														<span
															className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getPriorityBadgeClasses(
																priorityName
															)}`}
														>
															{priorityName}
														</span>
													);
												})()}
											</td>
											<td className="px-6 py-4 text-zinc-300">
												{(() => {
													const statusName = deficiency.status?.name ?? "Unknown";

													return (
														<span
															className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClasses(
																statusName
															)}`}
														>
															{statusName}
														</span>
													);
												})()}
											</td>
											<td className="px-6 py-4 text-zinc-400">
												{formatReportedDate(deficiency.reported_at)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</div>
				</div>

				{isModalOpen ? (
					<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-10 backdrop-blur-sm">
					<div
						role="dialog"
						aria-modal="true"
						className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#0f0f0f] shadow-[0_30px_90px_rgba(0,0,0,0.55)]"
					>
						<div className="border-b border-white/10 px-6 py-5">
							<h2 className="text-2xl font-black tracking-tight text-white">
								Report Deficiency
							</h2>
							<p className="mt-2 text-sm text-zinc-400">
								Document operational issues and route them into the readiness workflow.
							</p>
						</div>

						<form onSubmit={handleSubmit} className="space-y-6 px-6 py-6">
							{optionsErrorMessage ? (
								<div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
									{optionsErrorMessage}
								</div>
							) : null}

							{submitErrorMessage ? (
								<div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
									{submitErrorMessage}
								</div>
							) : null}

							{isOptionsLoading ? (
								<div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 text-sm text-zinc-400">
									Loading form options...
								</div>
							) : null}

							<div className="grid gap-5 md:grid-cols-2">
								<label className="block">
									<span className="mb-2 block text-sm font-semibold text-zinc-200">
										Category
									</span>
									<select
										value={formState.categoryId}
										onChange={(event) =>
											setFormState((current) => ({
												...current,
												categoryId: event.target.value,
											}))
										}
										className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/50"
									>
										<option value="">Select category</option>
										{categories.map((option) => (
											<option key={option.id} value={option.id}>
												{option.label}
											</option>
										))}
									</select>
								</label>

								<label className="block">
									<span className="mb-2 block text-sm font-semibold text-zinc-200">
										Priority
									</span>
									<select
										value={formState.priorityId}
										onChange={(event) =>
											setFormState((current) => ({
												...current,
												priorityId: event.target.value,
											}))
										}
										className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/50"
									>
										<option value="">Select priority</option>
										{priorities.map((option) => (
											<option key={option.id} value={option.id}>
												{option.label}
											</option>
										))}
									</select>
								</label>

								<label className="block md:col-span-2">
									<span className="mb-2 block text-sm font-semibold text-zinc-200">
										Apparatus
									</span>
									<select
										value={formState.apparatusId}
										onChange={(event) =>
											setFormState((current) => ({
												...current,
												apparatusId: event.target.value,
											}))
										}
										className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/50"
									>
										<option value="">Select apparatus</option>
										{apparatusOptions.map((option) => (
											<option key={option.id} value={option.id}>
												{option.name}
											</option>
										))}
									</select>
								</label>

								<label className="block md:col-span-2">
									<span className="mb-2 block text-sm font-semibold text-zinc-200">
										Description
									</span>
									<textarea
										rows={5}
										value={formState.description}
										onChange={(event) =>
											setFormState((current) => ({
												...current,
												description: event.target.value,
											}))
										}
										className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/50"
										placeholder="Describe the issue, impact, and any immediate hazards."
									/>
								</label>

								<label className="block md:col-span-2">
									<span className="mb-2 block text-sm font-semibold text-zinc-200">
										Location
									</span>
									<input
										type="text"
										value={formState.location}
										onChange={(event) =>
											setFormState((current) => ({
												...current,
												location: event.target.value,
											}))
										}
										className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/50"
										placeholder="Example: Officer side compartment 3"
									/>
								</label>

								<div className="block md:col-span-2">
									<span className="mb-2 block text-sm font-semibold text-zinc-200">
										Photo
									</span>
									<div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-4">
										<input
											type="file"
											accept="image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.heic,.heif"
											onChange={(event) => {
												const selectedFile = event.target.files?.[0] ?? null;
												setFormState((current) => ({
													...current,
													photo: selectedFile,
												}));
											}}
											className="block w-full text-sm text-zinc-400 file:mr-4 file:rounded-lg file:border-0 file:bg-red-600 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-red-500"
										/>
										<p className="mt-2 text-xs text-zinc-500">
											Photo is optional. Supported formats include JPG, PNG, and HEIC (when supported by your browser).
										</p>
									</div>
								</div>
							</div>

							<div className="flex justify-end gap-3 border-t border-white/10 pt-2">
								<button
									type="button"
									onClick={closeModal}
									className="rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={isSubmitting || isOptionsLoading}
									className="rounded-xl border border-red-500/30 bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
								>
									{isSubmitting ? "Submitting..." : "Submit Deficiency"}
								</button>
							</div>
						</form>
					</div>
					</div>
				) : null}
			</main>
		</PageLayout>
	);
}

export default function DeficienciesPage() {
	return (
		<Suspense>
			<DeficienciesPageContent />
		</Suspense>
	);
}
