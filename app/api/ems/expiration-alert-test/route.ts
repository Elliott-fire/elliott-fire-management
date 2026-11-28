import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getCurrentMember } from "@/lib/current-member";
import { hasDepartmentPermission } from "@/lib/member-permissions";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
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
  const departmentId = member?.departmentId ?? null;
  if (!departmentId) return NextResponse.json({ error: "Your department could not be identified." }, { status: 401 });

  const canManage = await hasDepartmentPermission(supabase, departmentId, member?.role, "inventory_management");
  if (!canManage) return NextResponse.json({ error: "You do not have permission to test EMS expiration alerts." }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const [{ data: department }, { data: recipient, error: recipientError }] = await Promise.all([
    admin.from("departments").select("name, ems_expiration_tracking_enabled").eq("id", departmentId).maybeSingle(),
    admin.from("department_notification_recipients")
      .select("member_id, active, member:members!inner(active, email, department_id)")
      .eq("department_id", departmentId).eq("notification_type", "ems_supply_low_stock").eq("active", true).maybeSingle(),
  ]);
  if (department?.ems_expiration_tracking_enabled !== true) {
    return NextResponse.json({ error: "Turn on expiration tracking before testing alerts." }, { status: 400 });
  }
  if (recipientError) {
    console.error("[ems-expiration-alert-test] recipient lookup failed", recipientError.message);
    return NextResponse.json({ error: "Unable to find the responsible EMS supply contact." }, { status: 500 });
  }
  const recipientMember = Array.isArray(recipient?.member) ? recipient.member[0] : recipient?.member;
  const email = typeof recipientMember?.email === "string" ? recipientMember.email.trim() : "";
  if (!recipient || recipientMember?.active !== true || recipientMember?.department_id !== departmentId || !email) {
    return NextResponse.json({ error: "Assign an active responsible member with an email address in EMS Supply Notifications first." }, { status: 400 });
  }

  const isThirtyDay = milestone === 30;
  const title = isThirtyDay ? "TEST: EMS supply expires in 30 days" : "TEST: EMS supply expired";
  const bodyText = isThirtyDay
    ? "This is a test of the 30-day EMS supply expiration warning. No inventory or expiration dates were changed."
    : "This is a test of the expired EMS supply alert. No inventory or expiration dates were changed.";
  const { error: notificationError } = await admin.from("notifications").insert({
    department_id: departmentId,
    member_id: recipient.member_id,
    type: "ems_supply_expiration_test",
    title,
    body: bodyText,
    href: "/inventory/ems-expirations",
  });
  if (notificationError) {
    console.error("[ems-expiration-alert-test] notification insert failed", notificationError.message);
    return NextResponse.json({ error: "The test bell notification could not be created." }, { status: 500 });
  }

  const sender = process.env.DEMO_REQUEST_SENDER;
  const apiKey = process.env.RESEND_API_KEY;
  if (!sender || !apiKey) {
    return NextResponse.json({ ok: true, emailSent: false, message: "The test bell notification was created, but email delivery is not configured on this preview." });
  }
  const subject = isThirtyDay
    ? "TEST ONLY - Redline HQ EMS supply 30-day expiration warning"
    : "TEST ONLY - Redline HQ EMS supply expired alert";
  const details = isThirtyDay
    ? "This is a test of the 30-day EMS supply expiration warning."
    : "This is a test of the expired EMS supply alert.";
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
  const resend = new Resend(apiKey);
  const { data: sent, error: sendError } = await resend.emails.send({
    from: sender,
    to: email,
    subject,
    text: `${details}\nDepartment: ${department?.name ?? "Your department"}\n\nThis is a test message sent from the Maple Ridge preview site. No inventory or expiration dates were changed.\n\nOpen Maple Ridge: ${new URL("/inventory/ems-expirations", request.url).toString()}`,
    html: `<h1>${escapeHtml(subject)}</h1><p>${escapeHtml(details)}</p><p>Department: ${escapeHtml(department?.name ?? "Your department")}</p><p>This is a test message sent from the Maple Ridge preview site. No inventory or expiration dates were changed.</p><p><a href="${escapeHtml(new URL("/inventory/ems-expirations", request.url).toString())}">Open Maple Ridge</a></p>`,
  }, { idempotencyKey: `ems-expiration-preview-test-${milestone}-${crypto.randomUUID()}` });

  if (sendError || !sent?.id) {
    console.error("[ems-expiration-alert-test] email send failed", sendError?.name ?? "missing_message_id");
    return NextResponse.json({ ok: true, emailSent: false, message: "The test bell notification was created, but the test email could not be sent. Check the preview email configuration." });
  }
  return NextResponse.json({ ok: true, emailSent: true, message: `Test bell notification created and test email sent to the responsible EMS supply contact (${email}).` });
}
