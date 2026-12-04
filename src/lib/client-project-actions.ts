import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";

export type ClientProject = {
  id: string;
  reference: string;
  title: string;
  summary: string;
  status: "planning" | "in_progress" | "waiting_client" | "review" | "completed" | "cancelled";
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
  updates: Array<{
    id: string;
    title: string;
    body: string;
    createdAt: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    description: string | null;
    status: "todo" | "in_progress" | "done" | "blocked";
    dueDate: string | null;
  }>;
};

/**
 * Returns only projects belonging to the verified signed-in customer.
 * The user id comes from authMiddleware, never from client input.
 */
export const listMyProjects = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      reference: string;
      title: string;
      summary: string;
      status: ClientProject["status"];
      target_date: string | null;
      created_at: string;
      updated_at: string;
    }>`
      select p.id, p.reference, p.title, p.summary, p.status,
             p.target_date, p.created_at, p.updated_at
      from projects p
      inner join client_accounts c on c.id = p.client_id
      where c.user_id = ${context.userId}
      order by p.updated_at desc
    `;
    if (rows.length === 0) return [] satisfies ClientProject[];
    const ids = rows.map((row) => row.id);
    const [updates, tasks] = await Promise.all([sql<{
      id: string;
      project_id: string;
      title: string;
      body: string;
      created_at: string;
    }>`
      select id, project_id, title, body, created_at
      from project_updates
      where project_id = any(${ids}::text[]) and visibility = 'client'
      order by created_at desc
    `, sql<{
      id: string;
      project_id: string;
      title: string;
      description: string | null;
      status: ClientProject["tasks"][number]["status"];
      due_date: string | null;
    }>`
      select id, project_id, title, description, status, due_date
      from project_tasks
      where project_id = any(${ids}::text[]) and visible_to_client = true
      order by position asc, created_at asc
    `]);
    return rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      title: row.title,
      summary: row.summary,
      status: row.status,
      targetDate: row.target_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      updates: updates
        .filter((update) => update.project_id === row.id)
        .map((update) => ({
          id: update.id,
          title: update.title,
          body: update.body,
          createdAt: update.created_at,
        })),
      tasks: tasks.filter((task) => task.project_id === row.id).map((task) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        status: task.status,
        dueDate: task.due_date,
      })),
    })) satisfies ClientProject[];
  });

