import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import PageLayout from "@/components/layout/PageLayout";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getCurrentMember } from "@/lib/current-member";

type DeficiencyRelation = {
	name: string | null;
};

type DeficiencyDetail = {
	id: string;
	deficiency_number: string | null;
	description: string | null;
	location: string | null;
	photo_path: string | null;
	reported_at: string | null;
	created_at: string | null;
	updated_at: string | null;
	reported_by: string | null;
	reported_by_member_id: string | null;
	assigned_to: string | null;
	category_id: string | null;
	priority_id: string | null;
	status_id: string | null;
	apparatus_id: string | null;
	fire_hose_id: string | null;
	scba_cylinder_id: string | null;
	scba_hydro_result_id: string | null;
	scba_pack_id: string | null;
	pie_equipment_id: string | null;
	ems_equipment_id: string | null;
	ppe_item_id: string | null;
	rope_item_id: string | null;
	fire_extinguisher_id: string | null;
	misc_fire_equipment_id: string | null;
	pager_id: string | null;
	fire_hose_inventory_number: string | null;
	scba_cylinder_number: string | null;
	scba_pack_number: string | null;
	pie_equipment_number: string | null;
	ems_equipment_name: string | null;
	ppe_item_name: string | null;
	rope_item_name: string | null;
	fire_extinguisher_number: string | null;
	fire_extinguisher_type: string | null;
	misc_fire_equipment_name: string | null;
	misc_fire_equipment_asset_number: string | null;
	pager_number: string | null;
	apparatus: DeficiencyRelation | null;
	category: DeficiencyRelation | null;
	priority: DeficiencyRelation | null;
	status: DeficiencyRelation | null;
};

type AssignedMember = {
	first_name: string | null;
	last_name: string | null;
};

type DeficiencyHistoryEntry = {
	id: string;
	event_type: string | null;
	event_description: string | null;
	created_at: string | null;
	member_id: string | null;
};

interface DeficiencyDetailPageProps {
	params: Promise<{
		id: string;
	}>;
}

function normalizeDeficiencyRelation(value: unknown): DeficiencyRelation | null {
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

function normalizeDeficiencyDetail(data: unknown): DeficiencyDetail {
	const row = (data ?? {}) as Record<string, unknown>;
	const priorityIdValue = row.priority;
	const statusIdValue = row.status;
	const categoryValue = row.category_id;
	const apparatusIdValue = row.apparatus_id;
	const fireHoseIdValue = row.fire_hose_id;
	const scbaCylinderIdValue = row.scba_cylinder_id;
	const scbaPackIdValue = row.scba_pack_id;
	const pieEquipmentIdValue = row.pie_equipment_id;
	const emsEquipmentIdValue = row.ems_equipment_id;
	const ppeItemIdValue = row.ppe_item_id;
	const ropeItemIdValue = row.rope_item_id;
	const fireExtinguisherIdValue = row.fire_extinguisher_id;
	const miscFireEquipmentIdValue = row.misc_fire_equipment_id;

	return {
		id: typeof row.id === "string" ? row.id : String(row.id ?? ""),
		deficiency_number:
			typeof row.deficiency_number === "string" ? row.deficiency_number : null,
		description: typeof row.description === "string" ? row.description : null,
		location: typeof row.location === "string" ? row.location : null,
		photo_path: typeof row.photo_path === "string" ? row.photo_path : null,
		reported_at: typeof row.reported_at === "string" ? row.reported_at : null,
		created_at: typeof row.created_at === "string" ? row.created_at : null,
		updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
		reported_by: typeof row.reported_by === "string" ? row.reported_by : null,
		reported_by_member_id:
			typeof row.reported_by_member_id === "string" ? row.reported_by_member_id : null,
		assigned_to: typeof row.assigned_to === "string" ? row.assigned_to : null,
		category_id: typeof categoryValue === "string" ? categoryValue : null,
		priority_id: typeof priorityIdValue === "string" ? priorityIdValue : null,
		status_id: typeof statusIdValue === "string" ? statusIdValue : null,
		apparatus_id: typeof apparatusIdValue === "string" ? apparatusIdValue : null,
		fire_hose_id: typeof fireHoseIdValue === "string" ? fireHoseIdValue : null,
		scba_cylinder_id: typeof scbaCylinderIdValue === "string" ? scbaCylinderIdValue : null,
		scba_hydro_result_id: typeof row.scba_hydro_result_id === "string" ? row.scba_hydro_result_id : null,
		scba_pack_id: typeof scbaPackIdValue === "string" ? scbaPackIdValue : null,
		pager_id: typeof row.pager_id === "string" ? row.pager_id : null,
		pie_equipment_id: typeof pieEquipmentIdValue === "string" ? pieEquipmentIdValue : null,
		ems_equipment_id: typeof emsEquipmentIdValue === "string" ? emsEquipmentIdValue : null,
		ppe_item_id: typeof ppeItemIdValue === "string" ? ppeItemIdValue : null,
		rope_item_id: typeof ropeItemIdValue === "string" ? ropeItemIdValue : null,
		fire_extinguisher_id:
			typeof fireExtinguisherIdValue === "string" ? fireExtinguisherIdValue : null,
		misc_fire_equipment_id:
			typeof miscFireEquipmentIdValue === "string" ? miscFireEquipmentIdValue : null,
		fire_hose_inventory_number:
			typeof row.fire_hose_inventory_number === "string"
				? row.fire_hose_inventory_number
				: null,
		scba_cylinder_number:
			typeof row.scba_cylinder_number === "string"
				? row.scba_cylinder_number
				: null,
		scba_pack_number:
			typeof row.scba_pack_number === "string" ? row.scba_pack_number : null,
		pie_equipment_number:
			typeof row.pie_equipment_number === "string" ? row.pie_equipment_number : null,
		ems_equipment_name:
			typeof row.ems_equipment_name === "string" ? row.ems_equipment_name : null,
		ppe_item_name: typeof row.ppe_item_name === "string" ? row.ppe_item_name : null,
		rope_item_name: typeof row.rope_item_name === "string" ? row.rope_item_name : null,
		fire_extinguisher_number:
			typeof row.fire_extinguisher_number === "string" ? row.fire_extinguisher_number : null,
		fire_extinguisher_type:
			typeof row.fire_extinguisher_type === "string" ? row.fire_extinguisher_type : null,
		misc_fire_equipment_name:
			typeof row.misc_fire_equipment_name === "string" ? row.misc_fire_equipment_name : null,
		misc_fire_equipment_asset_number:
			typeof row.misc_fire_equipment_asset_number === "string" ? row.misc_fire_equipment_asset_number : null,
		pager_number:
			typeof row.pager_number === "string" ? row.pager_number : null,
		apparatus: normalizeDeficiencyRelation(row.apparatus_info),
		category: normalizeDeficiencyRelation(row.category_info),
		priority: normalizeDeficiencyRelation(row.priority_info),
		status: normalizeDeficiencyRelation(row.status_info),
	};
}

function normalizeAssignedMember(data: unknown): AssignedMember | null {
	if (!data || typeof data !== "object") {
		return null;
	}

	const row = data as Record<string, unknown>;
	const firstNameValue = row.first_name;
	const lastNameValue = row.last_name;

	return {
		first_name: typeof firstNameValue === "string" ? firstNameValue : null,
		last_name: typeof lastNameValue === "string" ? lastNameValue : null,
	};
}

function normalizeDeficiencyHistory(data: unknown[] | null): DeficiencyHistoryEntry[] {
	return (data ?? []).map((record) => {
		const row = record as Record<string, unknown>;
		const idValue = row.id;

		return {
			id: typeof idValue === "string" ? idValue : String(idValue ?? ""),
			event_type: typeof row.event_type === "string" ? row.event_type : null,
			event_description:
				typeof row.event_description === "string" ? row.event_description : null,
			created_at: typeof row.created_at === "string" ? row.created_at : null,
			member_id: typeof row.member_id === "string" ? row.member_id : null,
		};
	});
}

function formatDateTime(value: string | null) {
	if (!value) {
		return "Not available";
	}

	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return value;
	}

	return date.toLocaleString("en-US", {
		year: "numeric",
		month: "short",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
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

export default async function DeficiencyDetailPage({
	params,
}: DeficiencyDetailPageProps) {
	const supabase = await createSupabaseServerClient();
	const currentMember = await getCurrentMember(supabase);
	if (!currentMember?.departmentId) notFound();
	const { id } = await params;

	const { data, error } = await supabase
		.from("deficiencies")
		.select(
			"*, fire_hose:fire_hose_id(inventory_number), scba_cylinder:scba_cylinder_id(cylinder_number), scba_pack:scba_pack_id(pack_number), pie_equipment:pie_equipment_id(equipment_number), ems_equipment:ems_equipment_id(equipment_name), ppe_item:ppe_item_id(item_name), rope_item:rope_item_id(rope_name, rope_identifier), fire_extinguisher:fire_extinguisher_id(extinguisher_number, extinguisher_type), misc_fire_equipment:misc_fire_equipment_id(equipment_name, asset_number), pager:pager_id(pager_number), category_info:deficiency_categories!fk_deficiencies_category(*), priority_info:deficiency_priorities!fk_deficiencies_priority(*), status_info:deficiency_statuses!fk_deficiencies_status(*), apparatus_info:apparatus!fk_deficiencies_apparatus(*)"
		)
		.eq("department_id", currentMember.departmentId)
		.eq("id", id)
		.maybeSingle();

	let normalizedDetailSource: Record<string, unknown> | null = null;
	if (data && typeof data === "object") {
		const row = data as Record<string, unknown>;
		const fireHoseRelation = Array.isArray(row.fire_hose) ? row.fire_hose[0] : row.fire_hose;
		const scbaCylinderRelation = Array.isArray(row.scba_cylinder) ? row.scba_cylinder[0] : row.scba_cylinder;
		const scbaPackRelation = Array.isArray(row.scba_pack) ? row.scba_pack[0] : row.scba_pack;
		const pieEquipmentRelation = Array.isArray(row.pie_equipment) ? row.pie_equipment[0] : row.pie_equipment;
		const emsEquipmentRelation = Array.isArray(row.ems_equipment) ? row.ems_equipment[0] : row.ems_equipment;
		const ppeItemRelation = Array.isArray(row.ppe_item) ? row.ppe_item[0] : row.ppe_item;
		const ropeItemRelation = Array.isArray(row.rope_item) ? row.rope_item[0] : row.rope_item;
		const fireExtinguisherRelation = Array.isArray(row.fire_extinguisher) ? row.fire_extinguisher[0] : row.fire_extinguisher;
		const miscFireEquipmentRelation = Array.isArray(row.misc_fire_equipment) ? row.misc_fire_equipment[0] : row.misc_fire_equipment;
		const pagerRelation = Array.isArray(row.pager) ? row.pager[0] : row.pager;

		normalizedDetailSource = {
			...row,
			fire_hose_inventory_number:
				fireHoseRelation && typeof fireHoseRelation === "object"
					? (fireHoseRelation as Record<string, unknown>).inventory_number
					: null,
			scba_cylinder_number:
				scbaCylinderRelation && typeof scbaCylinderRelation === "object"
					? (scbaCylinderRelation as Record<string, unknown>).cylinder_number
					: null,
			scba_pack_number:
				scbaPackRelation && typeof scbaPackRelation === "object"
					? (scbaPackRelation as Record<string, unknown>).pack_number
					: null,
			pie_equipment_number:
				pieEquipmentRelation && typeof pieEquipmentRelation === "object"
					? (pieEquipmentRelation as Record<string, unknown>).equipment_number
					: null,
			ems_equipment_name:
				emsEquipmentRelation && typeof emsEquipmentRelation === "object"
					? (emsEquipmentRelation as Record<string, unknown>).equipment_name
					: null,
			ppe_item_name:
				ppeItemRelation && typeof ppeItemRelation === "object"
					? (ppeItemRelation as Record<string, unknown>).item_name
					: null,
			rope_item_name:
				ropeItemRelation && typeof ropeItemRelation === "object"
					? ((ropeItemRelation as Record<string, unknown>).rope_name as string | undefined) ??
					  ((ropeItemRelation as Record<string, unknown>).rope_identifier as string | undefined) ??
					  null
					: null,
			fire_extinguisher_number:
				fireExtinguisherRelation && typeof fireExtinguisherRelation === "object"
					? ((fireExtinguisherRelation as Record<string, unknown>).extinguisher_number as string | undefined) ?? null
					: null,
			fire_extinguisher_type:
				fireExtinguisherRelation && typeof fireExtinguisherRelation === "object"
					? ((fireExtinguisherRelation as Record<string, unknown>).extinguisher_type as string | undefined) ?? null
					: null,
			misc_fire_equipment_name:
				miscFireEquipmentRelation && typeof miscFireEquipmentRelation === "object"
					? ((miscFireEquipmentRelation as Record<string, unknown>).equipment_name as string | undefined) ?? null
					: null,
			misc_fire_equipment_asset_number:
				miscFireEquipmentRelation && typeof miscFireEquipmentRelation === "object"
					? ((miscFireEquipmentRelation as Record<string, unknown>).asset_number as string | undefined) ?? null
					: null,
			pager_number:
				pagerRelation && typeof pagerRelation === "object"
					? ((pagerRelation as Record<string, unknown>).pager_number as string | undefined) ?? null
					: null,
		};
	}

	if (error) {
		return (
			<PageLayout>
				<div className="mx-auto max-w-4xl space-y-6">
					<Link
						href="/deficiencies"
						className="inline-flex items-center text-sm font-semibold text-zinc-300 transition hover:text-white"
					>
						Back to Active Log
					</Link>

					<div className="rounded-2xl border border-red-500/20 bg-[#111111] p-8 shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
						<p className="text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
							Unable to load deficiency
						</p>
						<h1 className="mt-3 text-3xl font-black tracking-tight text-white">
							Deficiency not found
						</h1>
						<p className="mt-3 text-zinc-400">
							We could not retrieve this deficiency record. It may have been removed or the link may be invalid.
						</p>
					</div>
				</div>
			</PageLayout>
		);
	}

	if (!data) {
		return (
			<PageLayout>
				<div className="mx-auto max-w-4xl space-y-6">
					<Link
						href="/deficiencies"
						className="inline-flex items-center text-sm font-semibold text-zinc-300 transition hover:text-white"
					>
						Back to Active Log
					</Link>

					<div className="rounded-2xl border border-white/10 bg-[#111111] p-8 shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
						<p className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-300">
							Deficiency Details
						</p>
						<h1 className="mt-3 text-3xl font-black tracking-tight text-white">
							Deficiency not found
						</h1>
						<p className="mt-3 text-zinc-400">
							The requested deficiency could not be found. Verify the link or return to the active log.
						</p>
					</div>
				</div>
			</PageLayout>
		);
	}

	const deficiency = normalizeDeficiencyDetail(normalizedDetailSource ?? data);
	const apparatusLabel = deficiency.apparatus?.name
		? deficiency.apparatus.name
		: deficiency.pager_id
			? `Pager — ${deficiency.pager_number ?? "Unknown"}`
			: deficiency.fire_hose_id
			? `Station Supply - Fire Hose ${deficiency.fire_hose_inventory_number ?? "Unknown"}`
			: deficiency.scba_cylinder_id
				? `Station Supply - SCBA Cylinder ${deficiency.scba_cylinder_number ?? "Unknown"}`
				: deficiency.scba_pack_id
					? `Station Supply - SCBA Pack ${deficiency.scba_pack_number ?? "Unknown"}`
					: deficiency.ems_equipment_id
						? `Station Supply - EMS Equipment ${deficiency.ems_equipment_name ?? "Unknown"}`
						: deficiency.ppe_item_id
							? `Station Supply - PPE ${deficiency.ppe_item_name ?? "Unknown"}`
							: deficiency.fire_extinguisher_id
								? `Station Supply - Fire Extinguisher ${deficiency.fire_extinguisher_number ?? "Unknown"}`
								: deficiency.misc_fire_equipment_id
									? `Station Supply - Misc Fire Equipment ${deficiency.misc_fire_equipment_name ?? "Unknown"}`
								: deficiency.rope_item_id
									? `Station Supply - Rope ${deficiency.rope_item_name ?? "Unknown"}`
					: "Unknown Apparatus";
	const statusName = deficiency.status?.name ?? "Unknown";
	const priorityName = deficiency.priority?.name ?? "Not set";
	const equipmentCategoryLabel = deficiency.pager_id
		? "Pager"
		: deficiency.fire_hose_id
		? "Fire Hose"
		: deficiency.scba_cylinder_id
			? "SCBA Cylinder"
			: deficiency.scba_pack_id
				? "SCBA Pack"
				: deficiency.ems_equipment_id
					? "EMS Equipment"
					: deficiency.ppe_item_id
						? "PPE"
						: deficiency.fire_extinguisher_id
							? "Fire Extinguisher"
							: deficiency.misc_fire_equipment_id
								? "Miscellaneous Fire Equipment"
						: deficiency.rope_item_id
							? "Rope"
				: deficiency.pie_equipment_id
					? "PIE Equipment"
					: deficiency.category?.name ?? "Uncategorized";
	const isResolved = statusName.trim().toLowerCase() === "resolved";
	const [{ data: canEditDeficiencyData }, { data: canResolveDeficiencyData }] = await Promise.all([
		supabase.rpc("can_edit_deficiency", { p_deficiency_id: deficiency.id }),
		supabase.rpc("can_resolve_deficiency", { p_deficiency_id: deficiency.id }),
	]);
	const canEditDeficiency = Boolean(canEditDeficiencyData);
	const canResolveDeficiency = Boolean(canResolveDeficiencyData);
	const reportedByMemberIds = Array.from(
		new Set(
			[deficiency.reported_by, deficiency.reported_by_member_id].filter(
				(memberId): memberId is string => typeof memberId === "string" && memberId.length > 0,
			),
		),
	);

	let reportedByNameById: Record<string, string> = {};

	if (reportedByMemberIds.length > 0) {
		const { data: reportedByMembersData } = await supabase
			.from("members")
			.select("id, first_name, last_name")
			.eq("department_id", currentMember.departmentId)
			.in("id", reportedByMemberIds);

		reportedByNameById = (reportedByMembersData ?? []).reduce<Record<string, string>>(
			(accumulator, memberRow) => {
				const row = memberRow as Record<string, unknown>;
				const idValue = row.id;
				const memberId = typeof idValue === "string" ? idValue : "";

				if (!memberId) {
					return accumulator;
				}

				const firstName = typeof row.first_name === "string" ? row.first_name.trim() : "";
				const lastName = typeof row.last_name === "string" ? row.last_name.trim() : "";
				const fullName = `${firstName} ${lastName}`.trim() || memberId;

				accumulator[memberId] = fullName;
				return accumulator;
			},
			{},
		);
	}

	const reportedByMemberId = deficiency.reported_by ?? deficiency.reported_by_member_id ?? null;
	const reportedBy = reportedByMemberId
		? reportedByNameById[reportedByMemberId] ?? reportedByMemberId
		: "Unassigned";

	let assignedMember: AssignedMember | null = null;

	if (deficiency.assigned_to) {
		const { data: assignedMemberData } = await supabase
			.from("members")
			.select("first_name, last_name")
			.eq("department_id", currentMember.departmentId)
			.eq("id", deficiency.assigned_to)
			.maybeSingle();

		assignedMember = normalizeAssignedMember(assignedMemberData);
	}

	const assignedToLabel = assignedMember
		? `${assignedMember.first_name ?? ""} ${assignedMember.last_name ?? ""}`.trim() ||
			"Unassigned"
		: "Unassigned";

	const photoUrl = deficiency.photo_path
		? supabase.storage.from("deficiency-photos").getPublicUrl(deficiency.photo_path).data
				.publicUrl
		: null;

	const { data: historyData, error: historyError } = await supabase
		.from("deficiency_history")
		.select("id, event_type, event_description, created_at, member_id")
		.eq("deficiency_id", deficiency.id)
		.order("created_at", { ascending: true });

	const historyEntries = normalizeDeficiencyHistory(historyData as unknown[] | null);
	const historyMemberIds = Array.from(
		new Set(
			historyEntries
				.map((entry) => entry.member_id)
				.filter((memberId): memberId is string => Boolean(memberId))
		)
	);

	let historyMemberNameById: Record<string, string> = {};

	if (historyMemberIds.length > 0) {
		const { data: historyMembersData } = await supabase
			.from("members")
			.select("id, first_name, last_name")
			.in("id", historyMemberIds);

		historyMemberNameById = (historyMembersData ?? []).reduce<Record<string, string>>(
			(accumulator, memberRow) => {
				const row = memberRow as Record<string, unknown>;
				const idValue = row.id;
				const memberId = typeof idValue === "string" ? idValue : "";

				if (!memberId) {
					return accumulator;
				}

				const firstName = typeof row.first_name === "string" ? row.first_name : "";
				const lastName = typeof row.last_name === "string" ? row.last_name : "";
				const fullName = `${firstName} ${lastName}`.trim() || memberId;

				accumulator[memberId] = fullName;
				return accumulator;
			},
			{}
		);
	}

	return (
		<PageLayout>
			<div className="mx-auto max-w-5xl space-y-8">
				<Link
					href="/deficiencies"
					className="inline-flex items-center text-sm font-semibold text-zinc-300 transition hover:text-white"
				>
					Back to Active Log
				</Link>

				<div className="rounded-2xl border border-white/10 bg-[#111111] p-8 shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
					<div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
						<div>
							<p className="text-sm font-semibold uppercase tracking-[0.2em] text-red-500">
								Deficiency Details
							</p>
							<h1 className="mt-2 text-4xl font-black tracking-tight text-white">
								{deficiency.deficiency_number ?? "Unassigned"}
							</h1>
						</div>

						<div className="flex flex-wrap items-center gap-2">
							<span
								className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusBadgeClasses(
									statusName
								)}`}
							>
								{statusName}
							</span>
							<span
								className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getPriorityBadgeClasses(
									priorityName
								)}`}
							>
								{priorityName}
							</span>
						</div>
					</div>

					<div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Apparatus</p>
							<p className="mt-2 text-sm font-semibold text-white">
								{apparatusLabel}
							</p>
						</div>

						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Category</p>
							<p className="mt-2 text-sm font-semibold text-white">{equipmentCategoryLabel}</p>
						</div>

						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Reported By</p>
							<p className="mt-2 text-sm font-semibold text-white">{reportedBy}</p>
						</div>

						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Assigned To</p>
							<p className="mt-2 text-sm font-semibold text-white">{assignedToLabel}</p>
						</div>

						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Reported Date</p>
							<p className="mt-2 text-sm font-semibold text-white">
								{formatDateTime(deficiency.reported_at)}
							</p>
						</div>

						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Created Date</p>
							<p className="mt-2 text-sm font-semibold text-white">
								{formatDateTime(deficiency.created_at)}
							</p>
						</div>

						<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Updated Date</p>
							<p className="mt-2 text-sm font-semibold text-white">
								{formatDateTime(deficiency.updated_at)}
							</p>
						</div>

						{deficiency.scba_hydro_result_id && deficiency.scba_cylinder_id ? (
							<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
								<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Hydrostatic Test</p>
								<Link href={`/inventory/scba-cylinders/hydrostatic-testing?cylinderId=${encodeURIComponent(deficiency.scba_cylinder_id)}&resultId=${encodeURIComponent(deficiency.scba_hydro_result_id)}`} className="mt-2 inline-flex text-sm font-semibold text-red-300 transition hover:text-red-200">
									View linked test
								</Link>
							</div>
						) : null}

						{deficiency.ppe_item_id ? (
							<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
								<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">PPE Link</p>
								<Link href="/inventory/ppe" className="mt-2 inline-flex text-sm font-semibold text-red-300 transition hover:text-red-200">
									{deficiency.ppe_item_name ?? "Open PPE Inventory"}
								</Link>
							</div>
						) : deficiency.fire_extinguisher_id ? (
							<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
								<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Fire Extinguisher Link</p>
								<Link href={`/inventory/fire-extinguishers?selectedItemId=${encodeURIComponent(deficiency.fire_extinguisher_id)}&refresh=${encodeURIComponent(deficiency.updated_at ?? deficiency.id)}`} className="mt-2 inline-flex text-sm font-semibold text-red-300 transition hover:text-red-200">
									{deficiency.fire_extinguisher_number ?? "Open Fire Extinguisher Inventory"}
								</Link>
							</div>
						) : deficiency.misc_fire_equipment_id ? (
							<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
								<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Misc Fire Equipment Link</p>
								<Link href={`/inventory/misc-fire-equipment?selectedItemId=${encodeURIComponent(deficiency.misc_fire_equipment_id)}&refresh=${encodeURIComponent(deficiency.updated_at ?? deficiency.id)}`} className="mt-2 inline-flex text-sm font-semibold text-red-300 transition hover:text-red-200">
									{deficiency.misc_fire_equipment_name ?? "Open Misc Fire Equipment Inventory"}
								</Link>
							</div>
						) : null}
					</div>

					<div className="mt-6 rounded-xl border border-white/10 bg-[#0d0d0d] p-5">
						<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Description</p>
						<p className="mt-3 text-sm leading-6 text-zinc-200">
							{deficiency.description ?? "No description provided."}
						</p>
					</div>

					<div className="mt-4 rounded-xl border border-white/10 bg-[#0d0d0d] p-5">
						<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Location</p>
						<p className="mt-3 text-sm leading-6 text-zinc-200">
							{deficiency.location ?? "Location not provided."}
						</p>
					</div>

					{photoUrl ? (
						<div className="mt-4 rounded-xl border border-white/10 bg-[#0d0d0d] p-5">
							<p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Photo</p>
							<a
								href={photoUrl}
								target="_blank"
								rel="noreferrer"
								className="mt-3 inline-block overflow-hidden rounded-lg border border-white/10 transition hover:border-red-500/40"
							>
								<Image
									src={photoUrl}
									alt="Deficiency photo"
									width={1200}
									height={800}
									unoptimized
									className="h-40 w-auto max-w-full object-cover"
								/>
							</a>
							<p className="mt-2 text-xs text-zinc-500">Click image to open full size.</p>
						</div>
					) : null}

					<div className="mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-6">
						{canEditDeficiency ? (
							<>
								<Link
									href={`/operations/deficiencies/${deficiency.id}/assign-repair`}
									className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
								>
									Assign Repair
								</Link>
								<Link
									href={`/operations/deficiencies/${deficiency.id}/edit`}
									className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
								>
									Edit
								</Link>
							</>
						) : null}
						{isResolved ? (
							<span className="rounded-xl border border-emerald-500/30 bg-emerald-600/80 px-4 py-2 text-sm font-semibold text-white opacity-60">
								Resolved
							</span>
						) : canResolveDeficiency ? (
							<Link
								href={`/operations/deficiencies/${deficiency.id}/resolve`}
								className="rounded-xl border border-emerald-500/30 bg-emerald-600/80 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
							>
								Resolve
							</Link>
						) : null}
						{!canEditDeficiency && !canResolveDeficiency ? (
							<span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-200">
								View Only
							</span>
						) : null}
					</div>
				</div>

				<div className="rounded-2xl border border-white/10 bg-[#111111] p-8 shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
					<div className="flex items-center justify-between gap-3">
						<h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-300">
							History
						</h2>
					</div>

					{historyError ? (
						<div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
							Unable to load deficiency history.
						</div>
					) : historyEntries.length === 0 ? (
						<div className="mt-5 rounded-xl border border-white/10 bg-[#0d0d0d] px-4 py-4 text-sm text-zinc-400">
							No history records yet.
						</div>
					) : (
						<div className="mt-6 space-y-4">
							{historyEntries.map((entry, index) => {
								const memberName = entry.member_id
									? historyMemberNameById[entry.member_id] ?? "Unknown member"
									: null;

								return (
									<div key={entry.id || `${entry.created_at}-${index}`} className="relative pl-8">
										{index < historyEntries.length - 1 ? (
											<div className="absolute left-[9px] top-6 h-[calc(100%+12px)] w-px bg-white/10" />
										) : null}
										<div className="absolute left-0 top-2.5 h-[18px] w-[18px] rounded-full border border-red-500/40 bg-red-500/20" />

										<div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
											<div className="flex flex-wrap items-center justify-between gap-3">
												<p className="text-sm font-semibold text-white">
													{entry.event_type ?? "Unknown event"}
												</p>
												<p className="text-xs uppercase tracking-[0.16em] text-zinc-500">
													{formatDateTime(entry.created_at)}
												</p>
											</div>
											<p className="mt-2 text-sm text-zinc-300">
												{entry.event_description ?? "No description provided."}
											</p>
											<p className="mt-3 text-xs text-zinc-500">
												Member: {memberName ?? "System"}
											</p>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</div>
			</div>
		</PageLayout>
	);
}
