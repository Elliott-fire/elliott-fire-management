"use client";

import { useEffect, useState } from "react";

export type GasMonitorFormValues = {
	monitorNumber: string;
	serialNumber: string;
	manufacturer: string;
	model: string;
	status: "In Service" | "Unassigned" | "Out of Service" | "Lost" | "Stolen" | "Retired";
	notes: string;
};

export type GasMonitorInitialAssignmentValues = {
	assignmentType: "Unassigned" | "Member" | "Apparatus" | "Station Storage";
	memberId: string;
	apparatusId: string;
};

type GasMonitorMemberOption = {
	id: string;
	label: string;
};

type GasMonitorApparatusOption = {
	id: string;
	label: string;
};

interface GasMonitorFormModalProps {
	isOpen: boolean;
	mode: "add" | "edit";
	initialValues?: GasMonitorFormValues;
	isSaving?: boolean;
	canDelete?: boolean;
	memberOptions?: GasMonitorMemberOption[];
	apparatusOptions?: GasMonitorApparatusOption[];
	onClose: () => void;
	onSave: (
		values: GasMonitorFormValues,
		initialAssignment?: GasMonitorInitialAssignmentValues,
	) => void;
	onAssign?: () => void;
	onHistory?: () => void;
	onRetire?: () => void;
	onDelete?: () => void;
	onReportDeficiency?: () => void;
}

const EMPTY_VALUES: GasMonitorFormValues = {
	monitorNumber: "",
	serialNumber: "",
	manufacturer: "",
	model: "",
	status: "Unassigned",
	notes: "",
};

const ADD_MODE_STATUS_OPTIONS: GasMonitorFormValues["status"][] = [
	"In Service",
	"Out of Service",
];

const STATUS_OPTIONS: GasMonitorFormValues["status"][] = [
	"In Service",
	"Out of Service",
	"Retired",
];

const EMPTY_INITIAL_ASSIGNMENT: GasMonitorInitialAssignmentValues = {
	assignmentType: "Unassigned",
	memberId: "",
	apparatusId: "",
};

function statusBadgeClasses(status: string) {
	if (status === "In Service") {
		return "border-green-700/40 bg-green-900/20 text-green-300";
	}

	if (status === "Unassigned") {
		return "border-amber-700/40 bg-amber-900/20 text-amber-300";
	}

	if (status === "Out of Service" || status === "Lost" || status === "Stolen") {
		return "border-red-700/40 bg-red-900/20 text-red-300";
	}

	if (status === "Retired") {
		return "border-neutral-600/40 bg-neutral-800 text-neutral-300";
	}

	return "border-white/15 bg-neutral-900 text-neutral-200";
}

export default function GasMonitorFormModal({
	isOpen,
	mode,
	initialValues,
	isSaving = false,
	canDelete = false,
	memberOptions = [],
	apparatusOptions = [],
	onClose,
	onSave,
	onAssign,
	onHistory,
	onRetire,
	onDelete,
	onReportDeficiency,
}: GasMonitorFormModalProps) {
	const [formValues, setFormValues] = useState<GasMonitorFormValues>(EMPTY_VALUES);
	const [initialAssignment, setInitialAssignment] = useState<GasMonitorInitialAssignmentValues>(
		EMPTY_INITIAL_ASSIGNMENT,
	);

	useEffect(() => {
		if (!isOpen) {
			return;
		}

		if (mode === "edit" && initialValues) {
			setFormValues({
				monitorNumber: initialValues.monitorNumber ?? "",
				serialNumber: initialValues.serialNumber ?? "",
				manufacturer: initialValues.manufacturer ?? "",
				model: initialValues.model ?? "",
				status: initialValues.status ?? "Unassigned",
				notes: initialValues.notes ?? "",
			});
			setInitialAssignment(EMPTY_INITIAL_ASSIGNMENT);
			return;
		}

		if (mode === "add") {
			setFormValues({ ...EMPTY_VALUES, status: "In Service" });
			setInitialAssignment(EMPTY_INITIAL_ASSIGNMENT);
			return;
		}

		setFormValues(EMPTY_VALUES);
		setInitialAssignment(EMPTY_INITIAL_ASSIGNMENT);
	}, [
		initialValues?.manufacturer,
		initialValues?.model,
		initialValues?.notes,
		initialValues?.monitorNumber,
		initialValues?.serialNumber,
		initialValues?.status,
		isOpen,
		mode,
	]);

	if (!isOpen) {
		return null;
	}

	return (
		<div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/70 px-3 py-3 sm:items-center sm:px-4 sm:py-4">
			<div className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-neutral-800 bg-[#2E2E2E] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.5)] sm:max-h-[calc(100dvh-2rem)] sm:p-6">
				<div className="flex items-start justify-between gap-4">
					<div>
						<h3 className="text-xl font-black text-white">{mode === "add" ? "Add Gas Monitor" : "Edit Gas Monitor"}</h3>
						<p className="mt-1 text-sm text-neutral-400">Track gas monitor identity, assignment, and calibration readiness.</p>
					</div>
					<span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusBadgeClasses(formValues.status)}`}>
						{formValues.status}
					</span>
				</div>

				<div className="mt-5 grid gap-3 md:grid-cols-2">
					<label className="block">
						<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Monitor Number *</span>
						<input
							value={formValues.monitorNumber}
							onChange={(event) => setFormValues((current) => ({ ...current, monitorNumber: event.target.value }))}
							className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
						/>
					</label>

					<label className="block">
						<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Serial Number *</span>
						<input
							value={formValues.serialNumber}
							onChange={(event) => setFormValues((current) => ({ ...current, serialNumber: event.target.value }))}
							className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
						/>
					</label>

					<label className="block">
						<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Manufacturer</span>
						<input
							value={formValues.manufacturer}
							onChange={(event) => setFormValues((current) => ({ ...current, manufacturer: event.target.value }))}
							className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
						/>
					</label>

					<label className="block">
						<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Model</span>
						<input
							value={formValues.model}
							onChange={(event) => setFormValues((current) => ({ ...current, model: event.target.value }))}
							className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
						/>
					</label>

					<label className="block">
						<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Status *</span>
						<select
							value={formValues.status}
							onChange={(event) => {
								const nextStatus = mode === "add"
									? (ADD_MODE_STATUS_OPTIONS.includes(event.target.value as GasMonitorFormValues["status"])
										? (event.target.value as GasMonitorFormValues["status"])
										: "In Service")
									: (STATUS_OPTIONS.includes(event.target.value as GasMonitorFormValues["status"])
										? (event.target.value as GasMonitorFormValues["status"])
										: "Unassigned");

								setFormValues((current) => ({
									...current,
									status: nextStatus,
								}));
							}}
							className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
						>
							{(mode === "add" ? ADD_MODE_STATUS_OPTIONS : STATUS_OPTIONS).map((status) => (
								<option key={status} value={status}>{status}</option>
							))}
						</select>
					</label>

					<label className="block md:col-span-2">
						<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Notes</span>
						<textarea
							rows={3}
							value={formValues.notes}
							onChange={(event) => setFormValues((current) => ({ ...current, notes: event.target.value }))}
							className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
						/>
					</label>

					{mode === "add" ? (
						<div className="rounded-xl border border-white/10 bg-[#1b1b1b] p-4 md:col-span-2">
							<p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-300">Initial Assignment</p>
							<p className="mt-1 text-xs text-neutral-500">Optionally assign this gas monitor while creating it.</p>

							<div className="mt-4 grid gap-3 md:grid-cols-2">
								<label className="block md:col-span-2">
									<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Assignment Type</span>
									<select
										value={initialAssignment.assignmentType}
										onChange={(event) => {
											const nextType =
												event.target.value === "Member" ||
												event.target.value === "Apparatus" ||
												event.target.value === "Station Storage" ||
												event.target.value === "Unassigned"
													? event.target.value
													: "Unassigned";

											setInitialAssignment((current) => ({
												...current,
												assignmentType: nextType,
												memberId: nextType === "Member" ? current.memberId : "",
												apparatusId: nextType === "Apparatus" ? current.apparatusId : "",
											}));
										}}
										className="w-full rounded-lg border border-white/10 bg-[#111111] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
									>
										<option value="Unassigned">Unassigned</option>
										<option value="Member">Department Member</option>
										<option value="Apparatus">Apparatus</option>											<option value="Station Storage">Station Storage</option>									</select>
								</label>

								{initialAssignment.assignmentType === "Member" ? (
									<label className="block md:col-span-2">
										<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Department Member *</span>
										<select
											value={initialAssignment.memberId}
											onChange={(event) =>
												setInitialAssignment((current) => ({
													...current,
													memberId: event.target.value,
												}))
											}
											className="w-full rounded-lg border border-white/10 bg-[#111111] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
										>
											<option value="">Select department member</option>
											{memberOptions.map((member) => (
												<option key={member.id} value={member.id}>{member.label}</option>
											))}
										</select>
									</label>
								) : null}

								{initialAssignment.assignmentType === "Apparatus" ? (
									<label className="block md:col-span-2">
										<span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300">Apparatus *</span>
										<select
											value={initialAssignment.apparatusId}
											onChange={(event) =>
												setInitialAssignment((current) => ({
													...current,
													apparatusId: event.target.value,
												}))
											}
											className="w-full rounded-lg border border-white/10 bg-[#111111] px-3 py-2 text-sm text-white focus:border-red-500/50 focus:outline-none"
										>
											<option value="">Select apparatus</option>
											{apparatusOptions.map((apparatus) => (
												<option key={apparatus.id} value={apparatus.id}>{apparatus.label}</option>
											))}
										</select>
									</label>
								) : null}
							</div>
						</div>
					) : null}
				</div>

				<div className="mt-6 flex flex-wrap items-center justify-between gap-3">
					<div className="flex flex-wrap items-center gap-2">
									{mode === "edit" && onAssign ? (
										<button
											type="button"
											onClick={onAssign}
											className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-100 transition hover:bg-red-500/20"
										>
											Assign
										</button>
									) : null}

									{mode === "edit" && onHistory ? (
										<button
											type="button"
											onClick={onHistory}
											className="rounded-lg border border-white/15 bg-neutral-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-neutral-800"
										>
											History
										</button>
									) : null}

									{mode === "edit" && onReportDeficiency ? (
										<button
											type="button"
											onClick={onReportDeficiency}
											className="rounded-lg border border-white/15 bg-neutral-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-neutral-800"
										>
											Report Deficiency
										</button>
									) : null}

									{mode === "edit" && onRetire ? (
							<button
								type="button"
								onClick={onRetire}
								className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/20"
							>
								Retire Monitor
							</button>
						) : null}

						{mode === "edit" && canDelete && onDelete ? (
							<button
								type="button"
								onClick={onDelete}
								className="rounded-lg border border-red-700/60 bg-red-900/20 px-3 py-2 text-xs font-semibold text-red-100 transition hover:bg-red-900/30"
							>
								Delete Monitor
							</button>
						) : null}
					</div>

					<div className="flex gap-2">
						<button
							type="button"
							onClick={onClose}
							className="rounded-lg border border-white/15 bg-neutral-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-neutral-800"
						>
							Cancel
						</button>
						<button
							type="button"
							disabled={isSaving}
							onClick={() => onSave(formValues, mode === "add" ? initialAssignment : undefined)}
							className="rounded-lg border border-red-500/40 bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
						>
							{isSaving ? "Saving..." : mode === "add" ? "Save Monitor" : "Update Monitor"}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
