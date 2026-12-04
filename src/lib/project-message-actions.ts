import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { z } from "zod";

const projectIdInput = z.object({ projectId: z.string().min(1).max(64) });
const messageInput = z.object({
  projectId: z.string().min(1).max(64),
  body: z.string().trim().min(1).max(4000),
});

export type ProjectMessage = {
  id: string;
  body: string;
  senderRole: "client" | "staff";
  senderName: string;
  createdAt: string;
};

async function getSql() {
  const db = await import("@/lib/db");
  return db.getSql();
}

async function requireProjectOwner(sql: Awaited<ReturnType<typeof getSql>>, projectId: string, userId: string) {
  const rows = await sql<{ id: string }>`
    select p.id
    from projects p
    inner join client_accounts c on c.id = p.client_id
    where p.id = ${projectId} and c.user_id = ${userId}
    limit 1
  `;
  if (!rows[0]) throw new Error("Projet introuvable ou accès non autorisé.");
}

async function requireStaff(sql: Awaited<ReturnType<typeof getSql>>, userId: string) {
  const auth = await import("@/lib/auth/require-staff.server");
  await auth.requireStaff(userId);
}

async function readMessages(sql: Awaited<ReturnType<typeof getSql>>, projectId: string) {
  const rows = await sql<{
    id: string;
    body: string;
    sender_role: "client" | "staff";
    sender_name: string;
    created_at: string;
  }>`
    select m.id, m.body, m.sender_role, u.name as sender_name, m.created_at
    from project_messages m
    inner join "user" u on u.id = m.author_user_id
    where m.project_id = ${projectId}
    order by m.created_at asc
    limit 200
  `;
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    senderRole: row.sender_role,
    senderName: row.sender_name,
    createdAt: row.created_at,
  })) satisfies ProjectMessage[];
}

/** Customer can only read messages for a project linked to their verified account. */
export const listClientProjectMessages = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(projectIdInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    await requireProjectOwner(sql, data.projectId, context.userId);
    return readMessages(sql, data.projectId);
  });

/** Customer replies are stored with their authenticated user id. */
export const sendClientProjectMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(messageInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    await requireProjectOwner(sql, data.projectId, context.userId);
    const id = globalThis.crypto.randomUUID();
    await sql`
      insert into project_messages (id, project_id, author_user_id, sender_role, body)
      values (${id}, ${data.projectId}, ${context.userId}, 'client', ${data.body})
    `;
    await sql`update projects set updated_at = now() where id = ${data.projectId}`;
    const notifications = await import("@/lib/notification-actions");
    await notifications.notifyStaff({
      actorUserId: context.userId, type: "project_message",
      title: "Nouveau message client", body: "Un client a envoyé un message sur un projet.",
      href: "/equipe/projets", entityType: "project", entityId: data.projectId,
    });
    return { id };
  });

/** Team access is checked server-side for both reading and sending. */
export const listTeamProjectMessages = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(projectIdInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql<{ id: string }>`select id from projects where id = ${data.projectId} limit 1`;
    if (!rows[0]) throw new Error("Projet introuvable.");
    return readMessages(sql, data.projectId);
  });

export const sendTeamProjectMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(messageInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql<{ id: string }>`select id from projects where id = ${data.projectId} limit 1`;
    if (!rows[0]) throw new Error("Projet introuvable.");
    const id = globalThis.crypto.randomUUID();
    await sql`
      insert into project_messages (id, project_id, author_user_id, sender_role, body)
      values (${id}, ${data.projectId}, ${context.userId}, 'staff', ${data.body})
    `;
    await sql`update projects set updated_at = now() where id = ${data.projectId}`;
    const recipients = await sql<{ user_id: string | null; title: string }>`
      select c.user_id, p.title from projects p
      inner join client_accounts c on c.id = p.client_id where p.id = ${data.projectId} limit 1
    `;
    const notifications = await import("@/lib/notification-actions");
    await notifications.notifyUser({
      recipientUserId: recipients[0]?.user_id, actorUserId: context.userId,
      type: "project_message", title: "Nouveau message de l'équipe",
      body: `L'équipe a répondu dans la conversation du projet « ${recipients[0]?.title ?? "votre projet"} ».`,
      href: "/espace-client", entityType: "project", entityId: data.projectId,
    });
    return { id };
  });
