"use client";

import { useState } from "react";

export default function EmsExpirationSettings({
  initialEnabled,
  canManage,
}: {
  initialEnabled: boolean;
  canManage: boolean;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState<30 | 0 | null>(null);
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [testError, setTestError] = useState(false);

  const updateSetting = async (nextValue: boolean) => {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/ems/expiration-settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: nextValue }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.enabled !== nextValue) {
        setMessage(typeof payload.error === "string" ? payload.error : "Unable to save this setting.");
        return;
      }
      setEnabled(nextValue);
      setMessage(nextValue ? "Expiration tracking is turned on." : "Expiration tracking is turned off.");
    } catch {
      setMessage("Unable to save this setting. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-neutral-800 bg-[#242424] p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white">Expiration Tracking</h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-400">
            Turn this on when your department wants to track expiration dates for EMS supplies, pediatric bags, and drug boxes.
            Turn it off to make expiration tracking optional for your department.
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={saving}
            onClick={() => updateSetting(!enabled)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-3 rounded-xl border px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${enabled ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200" : "border-white/15 bg-[#1b1b1b] text-neutral-300"}`}
          >
            <span className={`relative h-5 w-9 rounded-full transition ${enabled ? "bg-emerald-500" : "bg-neutral-600"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${enabled ? "left-[18px]" : "left-0.5"}`} />
            </span>
            {saving ? "Saving..." : enabled ? "On" : "Off"}
          </button>
        ) : (
          <span className="rounded-lg border border-white/10 px-3 py-2 text-sm text-neutral-400">
            {enabled ? "Enabled" : "Disabled"} · View only
          </span>
        )}
      </div>
      {message ? <p role="status" className="mt-3 text-sm text-neutral-300">{message}</p> : null}
    </section>
  );
}
