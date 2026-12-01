"use client";

import { useState, type FormEvent } from "react";

type AddPhysicalButtonProps = {
  memberId: string;
};

export default function AddPhysicalButton({ memberId }: AddPhysicalButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [physicalDate, setPhysicalDate] = useState("");
  const [location, setLocation] = useState("");
  const [doctor, setDoctor] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/personnel/physicals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memberId, physicalDate, location, doctor }),
      });
      const payload = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        setError(payload?.error || "Unable to save this physical record.");
        return;
      }
      setSaved(true);
      setIsOpen(false);
      setPhysicalDate("");
      setLocation("");
      setDoctor("");
    } catch {
      setError("Unable to save this physical record. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <span className="mt-2 block">
      <button
        type="button"
        onClick={() => { setSaved(false); setError(null); setIsOpen(true); }}
        className="hidden min-h-9 items-center rounded-lg border border-red-500/40 bg-red-600/15 px-3 py-1.5 text-sm font-semibold text-red-200 transition hover:border-red-400 hover:bg-red-600/25 lg:inline-flex"
      >
        Add Physical
      </button>
      {saved ? <span className="ml-3 text-xs font-medium text-emerald-300">Physical saved.</span> : null}
      {error && !isOpen ? <span className="ml-3 text-xs text-red-300">{error}</span> : null}
      {isOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-labelledby="add-physical-title">
          <form onSubmit={handleSubmit} className="w-full max-w-lg rounded-xl border border-neutral-700 bg-neutral-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="add-physical-title" className="text-xl font-bold text-white">Add Physical</h3>
                <p className="mt-1 text-sm text-neutral-400">Record the appointment details only. Do not enter medical information.</p>
              </div>
              <button type="button" onClick={() => setIsOpen(false)} className="rounded-lg px-2 py-1 text-neutral-400 hover:bg-white/10 hover:text-white" aria-label="Close">✕</button>
            </div>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-neutral-200">Physical Date
                <input required type="date" value={physicalDate} onChange={(event) => setPhysicalDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-white focus:border-red-500 focus:outline-none" />
              </label>
              <label className="block text-sm font-medium text-neutral-200">Location
                <input required maxLength={160} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Clinic or provider location" className="mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-white placeholder:text-neutral-500 focus:border-red-500 focus:outline-none" />
              </label>
              <label className="block text-sm font-medium text-neutral-200">Doctor
                <input required maxLength={160} value={doctor} onChange={(event) => setDoctor(event.target.value)} placeholder="Doctor's name" className="mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-white placeholder:text-neutral-500 focus:border-red-500 focus:outline-none" />
              </label>
            </div>
            {error ? <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setIsOpen(false)} disabled={isSaving} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-800 disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={isSaving} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{isSaving ? "Saving..." : "Save Physical"}</button>
            </div>
          </form>
        </div>
      ) : null}
    </span>
  );
}
