import { Resend } from "resend";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isAuthorizedCron, processNotificationEmails } from "@/lib/notifications/assignment-email";
import { createEmailQueue } from "@/lib/notifications/email-queue";
import { processEmailDeliveries, processFairEmailQueues, type EmailSender } from "@/lib/notifications/delivery-processor";
import { buildOperationalEmail, type OperationalEventType } from "@/lib/notifications/operational-email";
import { createOperationalEmailQueue, scanCertificationEmails } from "@/lib/notifications/operational-email-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function chicagoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    console.error("Notification email worker CRON_SECRET is not configured");
    return Response.json({ error: "Email worker is not configured." }, { status: 503 });
  }
  if (!isAuthorizedCron(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  const sender = process.env.DEMO_REQUEST_SENDER;
  const apiKey = process.env.RESEND_API_KEY;
  if (!sender || !apiKey) {
    console.error("Notification email worker sender or Resend key is not configured");
    return Response.json({ error: "Email delivery is not configured." }, { status: 503 });
  }
  try {
    const resend = new Resend(apiKey);
    const client = createSupabaseAdminClient();
    const send: EmailSender = async (message, idempotencyKey, signal) => {
        const requestOptions = { idempotencyKey, signal };
        const { data, error } = await resend.emails.send(message, requestOptions);
        if (error) {
          return {
            error: `resend_${error.name}`,
            retryable: !["validation_error", "missing_required_field", "invalid_api_key", "restricted_api_key"].includes(error.name),
          };
        }
        if (!data?.id) return { error: "resend_missing_message_id", retryable: true };
        return { id: data.id };
    };
    let expirationAlertsAccepted = 0;
    let expirationAlertsFailed = 0;
    try {
      const { error: scanError } = await client.rpc("scan_ems_supply_expiration_alerts", { p_limit: 500 });
      if (scanError) throw new Error(scanError.message);
      const { data: pendingAlerts, error: pendingError } = await client
        .from("ems_supply_expiration_alerts")
        .select("id, department_id, supply_batch_id, member_id, recipient_email, supply_name, department_name, expiration_date, milestone, attempts")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(50);
      if (pendingError) throw new Error(pendingError.message);
      for (const alert of pendingAlerts ?? []) {
        const [{ data: department }, { data: stock }, { data: recipient }] = await Promise.all([
          client.from("departments").select("ems_expiration_tracking_enabled").eq("id", alert.department_id).maybeSingle(),
          client.from("ems_supply_batches").select("quantity_remaining, expiration_date").eq("id", alert.supply_batch_id).eq("department_id", alert.department_id).maybeSingle(),
          client.from("department_notification_recipients").select("member_id, active, member:members!inner(active, email, department_id)").eq("department_id", alert.department_id).eq("member_id", alert.member_id).eq("notification_type", "ems_supply_low_stock").eq("active", true).maybeSingle(),
        ]);
        const member = Array.isArray(recipient?.member) ? recipient.member[0] : recipient?.member;
        const today = chicagoDate();
        const milestoneIsCurrent = alert.milestone === 30
          ? alert.expiration_date === addDays(today, 30)
          : alert.milestone === 0 && alert.expiration_date <= today;
        if (!milestoneIsCurrent || department?.ems_expiration_tracking_enabled !== true || !stock || Number(stock.quantity_remaining) <= 0
          || stock.expiration_date !== alert.expiration_date || !recipient || member?.active !== true
          || member?.department_id !== alert.department_id || member?.email !== alert.recipient_email) {
          await client.from("ems_supply_expiration_alerts").update({ status: "skipped", last_error: "alert_no_longer_eligible" })
            .eq("id", alert.id).eq("status", "pending");
          continue;
        }
        const subject = alert.milestone === 30
          ? `Redline HQ - EMS supply expires in 30 days: ${alert.supply_name}`
          : `Redline HQ - EMS supply expired: ${alert.supply_name}`;
        const details = alert.milestone === 30
          ? `The following EMS supply expires in 30 days.`
          : `The following EMS supply has reached its expiration date.`;
        const email = {
          from: sender,
          to: alert.recipient_email,
          subject,
          text: `${details}\nDepartment: ${alert.department_name}\nSupply: ${alert.supply_name}\nExpiration date: ${alert.expiration_date}\n\nOpen Redline HQ: https://redlinefirehq.com/inventory/ems-expirations`,
          html: `<h1>${escapeHtml(subject)}</h1><p>${escapeHtml(details)}</p><p>Department: ${escapeHtml(alert.department_name)}</p><p>Supply: ${escapeHtml(alert.supply_name)}</p><p>Expiration date: ${escapeHtml(alert.expiration_date)}</p><p><a href="https://redlinefirehq.com/inventory/ems-expirations">Open Redline HQ</a></p>`,
        };
        const { data: sent, error: sendError } = await resend.emails.send(email, {
          idempotencyKey: `ems-supply-expiration-${alert.id}`,
        });
        if (sendError || !sent?.id) {
          expirationAlertsFailed += 1;
          const nextAttempts = Number(alert.attempts ?? 0) + 1;
          await client.from("ems_supply_expiration_alerts").update({
            attempts: nextAttempts,
            status: nextAttempts >= 8 ? "skipped" : "pending",
            last_error: nextAttempts >= 8 ? "retry_limit_reached" : (sendError?.name ?? "resend_missing_message_id"),
          }).eq("id", alert.id).eq("status", "pending");
          continue;
        }
        const { error: markError } = await client.from("ems_supply_expiration_alerts").update({
          status: "sent", sent_at: new Date().toISOString(), last_error: null,
        }).eq("id", alert.id).eq("status", "pending");
        if (markError) {
          expirationAlertsFailed += 1;
          console.error("EMS expiration alert status update failed", alert.id, markError.message);
        } else {
          expirationAlertsAccepted += 1;
        }
      }
    } catch (error) {
      expirationAlertsFailed += 1;
      console.error("EMS supply expiration alerts failed", error instanceof Error ? error.message : "Unknown error");
    }
    let scanFailed = false;
    try {
      await scanCertificationEmails(client);
    } catch (error) {
      scanFailed = true;
      console.error("Certification email scan failed", error instanceof Error ? error.message : "Unknown error");
    }
    const operationalTypes: OperationalEventType[] = ["certification_expiration", "ems_supply_withdrawal"];
    const queues = await processFairEmailQueues([
      {
        name: "deficiency_assigned",
        processOne: () => processNotificationEmails({
          queue: createEmailQueue(client), sender, send, maxDeliveries: 1,
        }),
      },
      ...operationalTypes.map((eventType) => ({
        name: eventType,
        processOne: () => processEmailDeliveries({
          queue: createOperationalEmailQueue(client, eventType), send, maxDeliveries: 1,
          keyPrefix: "operational-email",
          build: (delivery) => buildOperationalEmail(delivery.recipientEmail, sender, delivery.payload),
        }),
      })),
    ]);
    const result = Object.values(queues.counts).reduce((sum, counts) => ({
      processed: sum.processed + counts.processed, accepted: sum.accepted + counts.accepted,
      failed: sum.failed + counts.failed,
    }), { processed: 0, accepted: 0, failed: 0 });
    result.accepted += expirationAlertsAccepted;
    result.failed += expirationAlertsFailed;
    if (scanFailed || queues.errors.length || expirationAlertsFailed) {
      return Response.json({
        ...result, error: "Some notification queues failed; retained delivery state requires review.",
      }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(result, {
      status: result.failed ? 502 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Notification email worker failed", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "Email worker failed; delivery state is retained for retry." }, { status: 500 });
  }
}
