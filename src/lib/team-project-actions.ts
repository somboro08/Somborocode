import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { z } from "zod";

const clientInput = z.object({
  displayName: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  organization: z.string().trim().max(160).optional(),
});

const projectInput = z.object({
  clientId: z.string().min(1).max(64),
  title: z.string().trim().min(3).max(180),
  summary: z.string().trim().min(10).max(4000),
  targetDate: z.iso.date().optional(),
});

const updateInput = z.object({
  projectId: z.string().min(1).max(64),
  title: z.string().trim().min(3).max(180),
  body: z.string().trim().min(3).max(4000),
  visibility: z.enum(["client", "internal"]).default("client"),
});

async function staffSql(userId: string) {
  const { requireStaff } = await import("@/lib/auth/require-staff.server");
  await requireStaff(userId);
  const { getSql } = await import("@/lib/db");
  return getSql();
}

function newId() {
  return globalThis.crypto.randomUUID();
}

function newReference(prefix: string) {
  const date = new Date();
  const stamp = date.toISOString().slice(2, 10).replaceAll("-", "");
  const suffix = globalThis.crypto.randomUUID().slice(0, 6).toUpperCase();
  return `${prefix}-${stamp}-${suffix}`;
}

/** List client records for the authorized internal team only. */
export const listClientAccounts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await staffSql(context.userId);
    return sql<{
      id: string;
      display_name: string;
      email: string;
      organization: string | null;
      linked: boolean;
      project_count: number;
      invitation_status: "pending" | "accepted" | "revoked" | "expired" | null;
      invitation_created_at: string | null;
      invitation_expires_at: string | null;
    }>`
      select c.id, c.display_name, c.email, c.organization,
             (c.user_id is not null) as linked,
             count(p.id)::int as project_count,
             invitation.status as invitation_status,
             invitation.created_at as invitation_created_at,
             invitation.expires_at as invitation_expires_at
      from client_accounts c
      left join projects p on p.client_id = c.id
      left join lateral (
        select i.status, i.created_at, i.expires_at
        from client_invitations i
        where i.client_id = c.id
        order by i.created_at desc
        limit 1
      ) invitation on true
      group by c.id, invitation.status, invitation.created_at, invitation.expires_at
      order by c.created_at desc
    `;
  });

/**
 * Create/update a customer record. Link only to an existing, verified account
 * whose Better Auth email exactly matches the supplied customer email.
 */
export const saveClientAccount = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(clientInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const users = await sql<{ id: string }>`
      select id from "user"
      where lower(email) = ${data.email} and "emailVerified" = true
      limit 1
    `;
    const linkedUserId = users[0]?.id ?? null;
    const existing = await sql<{ id: string }>`
      select id from client_accounts where lower(email) = ${data.email} limit 1
    `;
    if (linkedUserId) {
      const conflict = await sql<{ id: string }>`
        select id from client_accounts
        where user_id = ${linkedUserId} and id <> ${existing[0]?.id ?? ""}
        limit 1
      `;
      if (conflict[0]) throw new Error("Ce compte est déjà associé à un autre dossier client.");
    }
    if (existing[0]) {
      await sql`
        update client_accounts
        set display_name = ${data.displayName},
            organization = ${data.organization ?? null},
            user_id = ${linkedUserId},
            updated_at = now()
        where id = ${existing[0].id}
      `;
      return { id: existing[0].id, linked: Boolean(linkedUserId) };
    }
    const id = newId();
    await sql`
      insert into client_accounts (id, user_id, display_name, email, organization)
      values (${id}, ${linkedUserId}, ${data.displayName}, ${data.email}, ${data.organization ?? null})
    `;
    return { id, linked: Boolean(linkedUserId) };
  });

export const createClientProject = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(projectInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const clients = await sql<{ id: string }>`
      select id from client_accounts where id = ${data.clientId} limit 1
    `;
    if (!clients[0]) throw new Error("Client introuvable.");
    const id = newId();
    const reference = newReference("SC-PROJ");
    await sql`
      insert into projects (id, reference, client_id, title, summary, target_date)
      values (${id}, ${reference}, ${data.clientId}, ${data.title}, ${data.summary}, ${data.targetDate ?? null})
    `;
    return { id, reference };
  });

export const publishProjectUpdate = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(updateInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const projects = await sql<{ id: string }>`
      select id from projects where id = ${data.projectId} limit 1
    `;
    if (!projects[0]) throw new Error("Projet introuvable.");
    const id = newId();
    await sql`
      insert into project_updates (id, project_id, author_user_id, title, body, visibility)
      values (${id}, ${data.projectId}, ${context.userId}, ${data.title}, ${data.body}, ${data.visibility})
    `;
    await sql`update projects set updated_at = now() where id = ${data.projectId}`;
    return { id };
  });

export const listTeamProjects = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await staffSql(context.userId);
    const projects = await sql<{
      id: string;
      reference: string;
      client_name: string;
      title: string;
      status: string;
      updated_at: string;
    }>`
      select p.id, p.reference, c.display_name as client_name,
             p.title, p.status, p.updated_at
      from projects p
      inner join client_accounts c on c.id = p.client_id
      order by p.updated_at desc
    `;
    if (projects.length === 0) return [];
    const ids = projects.map((project) => project.id);
    const tasks = await sql<{
      id: string;
      project_id: string;
      title: string;
      description: string | null;
      status: "todo" | "in_progress" | "done" | "blocked";
      due_date: string | null;
      visible_to_client: boolean;
    }>`
      select id, project_id, title, description, status, due_date, visible_to_client
      from project_tasks
      where project_id = any(${ids}::text[])
      order by position asc, created_at asc
    `;
    return projects.map((project) => ({
      ...project,
      tasks: tasks.filter((task) => task.project_id === project.id),
    }));
  });

export const updateClientProjectStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    projectId: z.string().min(1).max(64),
    status: z.enum(["planning", "in_progress", "waiting_client", "review", "completed", "cancelled"]),
  }))
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const before = await sql<{ status: string; title: string }>`
      select status, title from projects where id = ${data.projectId} limit 1
    `;
    if (!before[0]) throw new Error("Projet introuvable.");
    const rows = await sql<{ id: string }>`
      update projects set status = ${data.status}, updated_at = now()
      where id = ${data.projectId}
      returning id
    `;
    if (!rows[0]) throw new Error("Projet introuvable.");
    if (before[0].status !== data.status) {
      const recipients = await sql<{ user_id: string | null }>`
        select c.user_id from projects p inner join client_accounts c on c.id = p.client_id
        where p.id = ${data.projectId} limit 1
      `;
      const notifications = await import("@/lib/notification-actions");
      const labels: Record<string, string> = {
        planning: "Préparation", in_progress: "En cours", waiting_client: "Votre retour est attendu",
        review: "En vérification", completed: "Terminé", cancelled: "Interrompu",
      };
      await notifications.notifyUser({
        recipientUserId: recipients[0]?.user_id, actorUserId: context.userId,
        type: "project_status", title: "Le statut de votre projet a changé",
        body: `« ${before[0].title} » est maintenant : ${labels[data.status] ?? data.status}.`,
        href: "/espace-client", entityType: "project", entityId: data.projectId,
      });
    }
    return { ok: true as const };
  });


const taskInput = z.object({
  projectId: z.string().min(1).max(64),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(2000).optional(),
  dueDate: z.iso.date().optional(),
  visibleToClient: z.boolean().default(false),
});

export const createProjectTask = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(taskInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const project = await sql<{ id: string }>`
      select id from projects where id = ${data.projectId} limit 1
    `;
    if (!project[0]) throw new Error("Projet introuvable.");
    const positionRows = await sql<{ next_position: number }>`
      select coalesce(max(position), -1) + 1 as next_position
      from project_tasks where project_id = ${data.projectId}
    `;
    const id = newId();
    await sql`
      insert into project_tasks
        (id, project_id, title, description, due_date, visible_to_client, position)
      values
        (${id}, ${data.projectId}, ${data.title}, ${data.description ?? null},
         ${data.dueDate ?? null}, ${data.visibleToClient}, ${positionRows[0]?.next_position ?? 0})
    `;
    await sql`update projects set updated_at = now() where id = ${data.projectId}`;
    return { id };
  });

export const listTeamProjectTasks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ projectId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    return sql<{
      id: string;
      title: string;
      description: string | null;
      status: "todo" | "in_progress" | "done" | "blocked";
      due_date: string | null;
      visible_to_client: boolean;
    }>`
      select id, title, description, status, due_date, visible_to_client
      from project_tasks
      where project_id = ${data.projectId}
      order by position asc, created_at asc
    `;
  });

export const updateProjectTask = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    taskId: z.string().min(1).max(64),
    status: z.enum(["todo", "in_progress", "done", "blocked"]),
    visibleToClient: z.boolean(),
  }))
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const rows = await sql<{ project_id: string }>`
      update project_tasks
      set status = ${data.status}, visible_to_client = ${data.visibleToClient}, updated_at = now()
      where id = ${data.taskId}
      returning project_id
    `;
    if (!rows[0]) throw new Error("Tâche introuvable.");
    await sql`update projects set updated_at = now() where id = ${rows[0].project_id}`;
    return { ok: true as const };
  });
