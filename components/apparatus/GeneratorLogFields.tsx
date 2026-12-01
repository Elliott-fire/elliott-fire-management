"use client";

import { useState } from "react";

type GeneratorLog = { date: string; timeOn: string; timeOff: string; details: string; fuelLevel: string };
function today() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts;
}
function parse(value: string | null): GeneratorLog {
  try {
    const parsed = value ? JSON.parse(value) : {};
    return { date: today(), timeOn: parsed.timeOn ?? "", timeOff: parsed.timeOff ?? "", details: parsed.details ?? "", fuelLevel: parsed.fuelLevel ?? "" };
  } catch { return { date: today(), timeOn: "", timeOff: "", details: "", fuelLevel: "" }; }
}
export default function GeneratorLogFields({ initialNote, saving, onSave }: { initialNote: string | null; saving: boolean; onSave: (note: string) => void }) {
  const [fields, setFields] = useState<GeneratorLog>(() => parse(initialNote));
  const update = (key: keyof GeneratorLog, value: string) => setFields(current => ({ ...current, [key]: value }));
  const valid = Boolean(fields.date && fields.timeOn.trim() && fields.timeOff.trim() && fields.details.trim() && fields.fuelLevel.trim());
  const input = "mt-1 min-h-12 w-full rounded-lg border border-white/15 bg-[#101010] px-3 py-2 text-base text-white outline-none focus:border-red-500";
  return <div className="mt-3 rounded-xl border border-red-500/25 bg-[#151515] p-3 sm:p-4">
    <h3 className="text-base font-bold text-white">ROFD Generator Log</h3>
    <div className="mt-3 grid grid-cols-2 gap-3">
      <label className="col-span-2 text-sm font-semibold text-neutral-300">Date<input className={input} type="date" value={fields.date} readOnly /></label>
      <label className="text-sm font-semibold text-neutral-300">Time On *<input className={input} type="text" inputMode="text" autoComplete="off" value={fields.timeOn} onChange={e => update("timeOn", e.target.value)} placeholder="Example: 7:00 AM" /></label>
      <label className="text-sm font-semibold text-neutral-300">Time Off *<input className={input} type="text" inputMode="text" autoComplete="off" value={fields.timeOff} onChange={e => update("timeOff", e.target.value)} placeholder="Example: 3:30 PM" /></label>
      <label className="col-span-2 text-sm font-semibold text-neutral-300">Details *<textarea className={input} rows={2} value={fields.details} onChange={e => update("details", e.target.value)} placeholder="Enter N/A if there is nothing to report" /></label>
      <label className="col-span-2 text-sm font-semibold text-neutral-300">Fuel Level *<input className={input} value={fields.fuelLevel} onChange={e => update("fuelLevel", e.target.value)} placeholder="Example: Full, 3/4, 75%" /></label>
    </div>
    <p className="mt-2 text-xs text-neutral-400">All fields are required. Enter N/A in Details when there is nothing to report.</p>
    <button type="button" disabled={!valid || saving} onClick={() => onSave(JSON.stringify(fields))} className="mt-3 min-h-12 w-full rounded-lg bg-emerald-600 px-4 text-sm font-bold uppercase tracking-wide text-white disabled:cursor-not-allowed disabled:opacity-40">{saving ? "Saving..." : "Save Generator Log & Mark Pass"}</button>
  </div>;
}
