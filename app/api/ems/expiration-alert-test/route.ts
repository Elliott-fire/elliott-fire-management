import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getCurrentMember } from "@/lib/current-member";
import { hasDepartmentPermission } from "@/lib/member-permissions";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Milestone = 30 | 0;

export async function POST(request: Request) {
  // This endpoint is deliberately unavailable outside Vercel Preview.
  if (process.env.VERCEL_ENV !== "preview"
    || process.env.VERCEL_GIT_COMMIT_REF !== "fix/ems-bags-unified-navigation-expiration-toggle") {
    return NextResponse.json({ error: "Alert testing is only available on the Maple Ridge preview site." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const milestone: Milestone | null = body?.milestone === 30 ? 30 : body?.milestone === 0 ? 0 : null;
  if (milestone === null) return NextResponse.json({ error: "Choose a valid alert test." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const member = await getCurrentMember(supabase);
  if (!member?.departmentId) {
    return NextResponse.json({ error: "Your department could not be identified." }, { status: 401 });
  }

  const canManage = await hasDepartmentPermission(
    supabase,
    member.departmentId,
    member.role,
    "inventory_management",
  );
  if (!canManage) {
    return NextResponse.json({ error: "You do not have permission to test EMS expiration alerts." }, { status: 403 });
  }

  // This authenticated, permission-checked database function creates the bell
  // notification and returns only the designated contact needed for the test email.
  const { data, error } = await supabase.rpc("create_ems_expiration_alert_test", {
    p_milestone: milestone,
  });
  if (error) {
    const message = error.message || "";
    const safeMessages = [
      "Choose a valid alert test.",
      "Your department could not be identified.",
      "You do not have permission to test EMS expiration alerts.",
      "Turn on expiration tracking before testing alerts.",
      "Assign an active responsible member with an email address in EMS Supply Notifications first.",
    ];
    const safeMessage = safeMessages.find((item) => message.includes(item));
    if (safeMessage) return NextResponse.json({ error: safeMessage }, { status: 400 });
    console.error("[ems-expiration-alert-test] database operation failed", error.code ?? "unknown");
    return NextResponse.json({ error: "Unable to create the test alert. Please try again." }, { status: 500 });
  }

  const result = Array.isArray(data) ? data[0] : data;
  const email = typeof result?.recipient_email === "string" ? result.recipient_email.trim() : "";
  const departmentName = typeof result?.department_name === "string" ? result.department_name : "Your department";
  if (!email) {
    return NextResponse.json({ error: "The responsible EMS supply contact does not have an email address." }, { status: 400 });
  }

  const sender = process.env.DEMO_REQUEST_SENDER;
  const apiKey = process.env.RESEND_API_KEY;
  if (!sender || !apiKey) {
    return NextResponse.json({
      ok: true,
      emailSent: false,
      message: "The test bell notification was created, but email delivery is not configured on this preview.",
    });
  }

  const isThirtyDay = milestone === 30;
  const subject = isThirtyDay
    ? "TEST ONLY - Redline HQ EMS supply 30-day expiration warning"
    : "TEST ONLY - Redline HQ EMS supply expired alert";
  const details = isThirtyDay
    ? "This is a test of the 30-day EMS supply expiration warning."
    : "This is a test of the expired EMS supply alert.";
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
  const previewUrl = new URL("/inventory/ems-expirations", request.url).toString();
  const resend = new Resend(apiKey);
  const { data: sent, error: sendError } = await resend.emails.send({
    from: sender,
    to: email,
    subject,
    text: `${details}\nDepartment: ${departmentName}\n\nThis is a test message sent from the Maple Ridge preview site. No inventory or expiration dates were changed.\n\nOpen Maple Ridge: ${previewUrl}`,
    html: `<h1>${escapeHtml(subject)}</h1><p>${escapeHtml(details)}</p><p>Department: ${escapeHtml(departmentName)}</p><p>This is a test message sent from the Maple Ridge preview site. No inventory or expiration dates were changed.</p><p><a href="${escapeHtml(previewUrl)}">Open Maple Ridge</a></p>`,
  }, { idempotencyKey: `ems-expiration-preview-test-${milestone}-${crypto.randomUUID()}` });

  if (sendError || !sent?.id) {
    console.error("[ems-expiration-alert-test] email send failed", sendError?.name ?? "missing_message_id");
    return NextResponse.json({
      ok: true,
      emailSent: false,
      message: "The test bell notification was created, but the test email could not be sent. Check the preview email configuration.",
    });
  }

  return NextResponse.json({
    ok: true,
    emailSent: true,
    message: `Test bell notification created and test email sent to the responsible EMS supply contact (${email}).`,
  });
}
