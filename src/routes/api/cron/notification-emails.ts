import { createFileRoute } from "@tanstack/react-router";
import { env } from "@/lib/env.server";
import { processPendingNotificationEmails } from "@/lib/notification-email.server";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/cron/notification-emails")({
  server: { handlers: {
    GET: async ({ request }) => {
      const secret = env("CRON_SECRET");
      if (!secret) return json({ error: "CRON_SECRET non configuré." }, 503);
      if (request.headers.get("authorization") !== `Bearer ${secret}`) {
        return json({ error: "Non autorisé." }, 401);
      }
      if (!env("RESEND_API_KEY") || !env("EMAIL_FROM") || !env("APP_URL")) {
        return json({ error: "RESEND_API_KEY, EMAIL_FROM et APP_URL doivent être configurés." }, 503);
      }
      try {
        const result = await processPendingNotificationEmails(5);
        return json({ ok: true, ...result });
      } catch (error) {
        console.error("[notification-email-cron] Worker failed:", error);
        return json({ error: "Le traitement de la file e-mail a échoué." }, 500);
      }
    },
  } },
});
