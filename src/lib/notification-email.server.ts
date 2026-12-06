import { env } from "@/lib/env.server";

const MAX_ATTEMPTS = 8;
const BATCH_SIZE = 5;

type OutboxEmail = {
  id: string;
  recipient_email: string;
  subject: string;
  body: string;
  href: string | null;
  attempts: number;
};

async function getSql() {
  const { getSql: connect } = await import("@/lib/db");
  return connect();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function applicationUrl() {
  const raw = env("APP_URL");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function emailMarkup(email: OutboxEmail, appUrl: string) {
  const href = email.href ? new URL(email.href, appUrl).toString() : null;
  const safeTitle = escapeHtml(email.subject);
  const safeBody = escapeHtml(email.body).replace(/\n/g, "<br>");
  const action = href
    ? `<p style="margin:28px 0"><a href="${escapeHtml(href)}" style="background:#c8f169;color:#111827;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600">Ouvrir mon espace</a></p>`
    : "";
  return {
    html: `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f4ef;padding:32px 16px;font-family:Arial,sans-serif;color:#171923"><main style="max-width:560px;margin:auto;background:#fff;padding:32px;border-radius:14px"><p style="font-size:12px;letter-spacing:2px;font-weight:bold;color:#68705c">SOMBORO CODE</p><h1 style="font-size:22px;margin:24px 0 12px">${safeTitle}</h1><p style="font-size:15px;line-height:1.7;color:#454a50">${safeBody}</p>${action}<p style="font-size:12px;color:#8a8d87;border-top:1px solid #eee;padding-top:18px">Vous recevez cet e-mail car une activité concerne votre espace Somboro Code.</p></main></body></html>`,
    text: `${email.subject}\n\n${email.body}${href ? `\n\nOuvrir mon espace : ${href}` : ""}\n\nSomboro Code`,
  };
}

function retryDelayMinutes(attempt: number) {
  return Math.min(360, 5 * 2 ** Math.max(0, attempt - 1));
}

async function sendEmail(email: OutboxEmail) {
  const apiKey = env("RESEND_API_KEY");
  const from = env("EMAIL_FROM");
  const appUrl = applicationUrl();
  if (!apiKey || !from || !appUrl) {
    throw new Error("Configuration e-mail manquante ou invalide : RESEND_API_KEY, EMAIL_FROM et APP_URL sont requis.");
  }
  const content = emailMarkup(email, appUrl);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": email.id,
    },
    body: JSON.stringify({
      from, to: [email.recipient_email], subject: email.subject,
      html: content.html, text: content.text,
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 800);
    throw new Error(`Resend HTTP ${response.status}: ${detail}`);
  }
}

async function finishFailure(sql: Awaited<ReturnType<typeof getSql>>, email: OutboxEmail, error: unknown) {
  const attempts = email.attempts + 1;
  const dead = attempts >= MAX_ATTEMPTS;
  const message = (error instanceof Error ? error.message : "Erreur inconnue").slice(0, 1000);
  const delay = retryDelayMinutes(attempts);
  await sql`
    update notification_email_outbox
    set status = ${dead ? "dead" : "pending"},
        attempts = ${attempts},
        next_attempt_at = now() + (${delay}::text || ' minutes')::interval,
        locked_until = null,
        last_error = ${message}
    where id = ${email.id} and status = 'processing'
  `;
}

export async function deliverNotificationEmail(outboxId: string) {
  const sql = await getSql();
  const claimed = await sql<OutboxEmail>`
    update notification_email_outbox
    set status = 'processing', locked_until = now() + interval '2 minutes'
    where id = ${outboxId} and status = 'pending' and next_attempt_at <= now()
    returning id, recipient_email, subject, body, href, attempts
  `;
  if (!claimed[0]) return { sent: 0, failed: 0, skipped: 1 };
  try {
    await sendEmail(claimed[0]);
    await sql`
      update notification_email_outbox
      set status = 'sent', sent_at = now(), locked_until = null, last_error = null
      where id = ${outboxId} and status = 'processing'
    `;
    return { sent: 1, failed: 0, skipped: 0 };
  } catch (error) {
    await finishFailure(sql, claimed[0], error);
    console.error("[notification-email] Delivery failed:", error);
    return { sent: 0, failed: 1, skipped: 0 };
  }
}

export async function processPendingNotificationEmails(limit = BATCH_SIZE) {
  const sql = await getSql();
  const safeLimit = Math.max(1, Math.min(BATCH_SIZE, Math.trunc(limit)));
  const claimed = await sql<OutboxEmail>`
    with candidates as (
      select id from notification_email_outbox
      where (status = 'pending' and next_attempt_at <= now())
         or (status = 'processing' and locked_until < now())
      order by created_at asc
      limit ${safeLimit}
      for update skip locked
    )
    update notification_email_outbox o
    set status = 'processing', locked_until = now() + interval '2 minutes'
    from candidates c
    where o.id = c.id
    returning o.id, o.recipient_email, o.subject, o.body, o.href, o.attempts
  `;
  const results = await Promise.all(claimed.map(async (email) => {
    try {
      await sendEmail(email);
      await sql`
        update notification_email_outbox
        set status = 'sent', sent_at = now(), locked_until = null, last_error = null
        where id = ${email.id} and status = 'processing'
      `;
      return "sent" as const;
    } catch (error) {
      await finishFailure(sql, email, error);
      console.error("[notification-email] Delivery failed:", error);
      return "failed" as const;
    }
  }));
  return {
    processed: claimed.length,
    sent: results.filter((result) => result === "sent").length,
    failed: results.filter((result) => result === "failed").length,
  };
}
