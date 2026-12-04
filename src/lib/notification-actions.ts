import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { z } from "zod";

export type AppNotification = {
  id: string;
  type: "project_message" | "quote_sent" | "quote_response" | "project_status" | "document_shared";
  title: string;
  body: string;
  href: string | null;
  created_at: string;
  read_at: string | null;
};

async function getSql() {
  const { getSql: connect } = await import("@/lib/db");
  return connect();
}

/** Best-effort side effect: a notification outage must never roll back or misreport a completed business action. */
export async function notifyUser(input: {
  recipientUserId: string | null | undefined;
  actorUserId?: string | null;
  type: AppNotification["type"];
  title: string;
  body: string;
  href?: string | null;
  entityType?: string | null;
  entityId?: string | null;
}) {
  if (!input.recipientUserId) return;
  const href = input.href?.startsWith("/") && !input.href.startsWith("//") ? input.href : null;
  try {
    const sql = await getSql();
    await sql`
      insert into user_notifications
        (id, recipient_user_id, actor_user_id, type, title, body, href, entity_type, entity_id)
      select ${globalThis.crypto.randomUUID()}, ${input.recipientUserId}, ${input.actorUserId ?? null},
        ${input.type}, ${input.title.slice(0, 160)}, ${input.body.slice(0, 500)}, ${href},
        ${input.entityType ?? null}, ${input.entityId ?? null}
      where exists (select 1 from "user" where id = ${input.recipientUserId})
    `;
  } catch (error) {
    console.error("[notifications] Could not create notification:", error);
  }
}

export async function notifyStaff(input: Omit<Parameters<typeof notifyUser>[0], "recipientUserId">) {
  try {
    const sql = await getSql();
    const recipients = await sql<{ user_id: string }>`select user_id from staff_members`;
    await Promise.all(recipients.map(({ user_id }) => notifyUser({ ...input, recipientUserId: user_id })));
  } catch (error) {
    console.error("[notifications] Could not notify staff:", error);
  }
}

const pageInput = z.object({ limit: z.number().int().min(1).max(50).default(30) });
const idInput = z.object({ notificationId: z.string().min(1).max(64) });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(pageInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    return sql<AppNotification>`
      select id, type, title, body, href, created_at, read_at
      from user_notifications
      where recipient_user_id = ${context.userId}
      order by created_at desc
      limit ${data.limit}
    `;
  });

export const getUnreadNotificationCount = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{ count: number }>`
      select count(*)::int as count from user_notifications
      where recipient_user_id = ${context.userId} and read_at is null
    `;
    return rows[0]?.count ?? 0;
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    await sql`
      update user_notifications set read_at = coalesce(read_at, now())
      where id = ${data.notificationId} and recipient_user_id = ${context.userId}
    `;
    return { ok: true as const };
  });

export const markAllNotificationsRead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await sql`
      update user_notifications set read_at = now()
      where recipient_user_id = ${context.userId} and read_at is null
    `;
    return { ok: true as const };
  });
