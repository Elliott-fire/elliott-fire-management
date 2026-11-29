"use client";

import { useState } from "react";

export default function EmsExpirationSettings({
  initialEnabled,
  canManage,
  isPreview,
}: {
  initialEnabled: boolean;
  canManage: boolean;
  isPreview: boolean;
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

  const sendTestAlert = async (milestone: 30 | 0) => {
    setTesting(milestone);
    setTestMessage(null);
    setTestError(false);
    try {
      const response = await fetch("/api/ems/expiration-alert-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ milestone }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setTestError(true);
        setTestMessage(typeof payload.error === "string" ? payload.error : "Unable to run this alert test.");
      } else {
        setTestMessage(typeof payload.message === "string" ? payload.message : "Test alert completed.");
        setTestError(payload.emailSent === false);
      }
    } catch {
      setTestError(true);
      setTestMessage("Unable to run this alert test. Please try again.");
    } finally {
      setTesting(null);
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
      {isPreview && canManage && enabled ? (
        <div className="mt-5 border-t border-white/10 pt-4">
          <h3 className="text-sm font-semibold text-white">Test Expiration Alerts</h3>
          <p className="mt-1 text-xs text-neutral-400">
            Preview testing only. Sends a clearly labeled test email to the responsible EMS supply contact and adds a test notification to that member&apos;s bell. No inventory or expiration dates are changed.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={testing !== null} onClick={() => void sendTestAlert(30)}
              className="rounded-lg border border-white/15 bg-[#1b1b1b] px-3 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-[#303030] disabled:opacity-50">
              {testing === 30 ? "Sending..." : "Test 30-Day Warning"}
            </button>
            <button type="button" disabled={testing !== null} onClick={() => void sendTestAlert(0)}
              className="rounded-lg border border-red-500/30 bg-red-950/20 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-950/40 disabled:opacity-50">
              {testing === 0 ? "Sending..." : "Test Expired Alert"}
            </button>
          </div>
          {testMessage ? <p role="status" className={`mt-3 text-sm ${testError ? "text-amber-300" : "text-emerald-300"}`}>{testMessage}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
