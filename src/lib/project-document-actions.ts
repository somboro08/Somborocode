import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";

const projectInput = z.object({ projectId: z.string().min(1).max(64) });
const documentInput = z.object({ documentId: z.string().min(1).max(64) });
async function getSql() { const db = await import("@/lib/db"); return db.getSql(); }
async function staff(userId: string) { const auth = await import("@/lib/auth/require-staff.server"); await auth.requireStaff(userId); }

export type ProjectDocument = {
  id: string; project_id: string; original_name: string; content_type: string;
  byte_size: number; visibility: "team" | "client"; created_at: string;
};

export const listTeamProjectDocuments = createServerFn({ method: "GET" })
  .middleware([authMiddleware]).validator(projectInput)
  .handler(async ({ data, context }) => {
    await staff(context.userId);
    const sql = await getSql();
    const project = await sql<{ id: string }>`select id from projects where id = ${data.projectId} limit 1`;
    if (!project[0]) throw new Error("Projet introuvable.");
    return sql<ProjectDocument>`
      select id, project_id, original_name, content_type, byte_size, visibility, created_at
      from project_documents where project_id = ${data.projectId} and deleted_at is null
      order by created_at desc
    `;
  });

export const listMyProjectDocuments = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    return sql<ProjectDocument>`
      select d.id, d.project_id, d.original_name, d.content_type, d.byte_size, d.visibility, d.created_at
      from project_documents d
      inner join projects p on p.id = d.project_id
      inner join client_accounts c on c.id = p.client_id
      where c.user_id = ${context.userId} and d.visibility = 'client' and d.deleted_at is null
      order by d.created_at desc
    `;
  });

export const getProjectDocumentDownloadUrl = createServerFn({ method: "POST" })
  .middleware([authMiddleware]).validator(documentInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const rows = await sql<{ storage_path: string; original_name: string; project_id: string; visibility: "team" | "client" }>`
      select d.storage_path, d.original_name, d.project_id, d.visibility
      from project_documents d where d.id = ${data.documentId} and d.deleted_at is null limit 1
    `;
    const document = rows[0];
    if (!document) throw new Error("Document introuvable.");
    const auth = await import("@/lib/auth/require-staff.server");
    let allowed = false;
    try { await auth.requireStaff(context.userId); allowed = true; }
    catch {
      const ownership = await sql<{ id: string }>`
        select p.id from projects p inner join client_accounts c on c.id = p.client_id
        where p.id = ${document.project_id} and c.user_id = ${context.userId} limit 1
      `;
      allowed = Boolean(ownership[0]) && document.visibility === "client";
    }
    if (!allowed) throw new Error("Accès non autorisé à ce document.");
    const storage = await import("@/lib/project-document-storage.server");
    return { url: await storage.createProjectDocumentSignedUrl(document.storage_path, document.original_name) };
  });

export const setProjectDocumentVisibility = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ documentId: z.string().min(1).max(64), visibility: z.enum(["team", "client"]) }))
  .handler(async ({ data, context }) => {
    await staff(context.userId);
    const sql = await getSql();
    const before = await sql<{ id: string; original_name: string; visibility: string; project_id: string }>`
      select id, original_name, visibility, project_id
      from project_documents where id = ${data.documentId} and deleted_at is null limit 1
    `;
    if (!before[0]) throw new Error("Document introuvable.");
    const rows = await sql<{ id: string }>`
      update project_documents set visibility = ${data.visibility}
      where id = ${data.documentId} and deleted_at is null returning id
    `;
    if (!rows[0]) throw new Error("Document introuvable.");
    if (data.visibility === "client" && before[0].visibility !== "client") {
      const recipients = await sql<{ user_id: string | null }>`
        select c.user_id from projects p inner join client_accounts c on c.id = p.client_id
        where p.id = ${before[0].project_id} limit 1
      `;
      const notifications = await import("@/lib/notification-actions");
      await notifications.notifyUser({
        recipientUserId: recipients[0]?.user_id, actorUserId: context.userId,
        type: "document_shared", title: "Un document a été partagé avec vous",
        body: `Le document « ${before[0].original_name} » est maintenant disponible dans votre espace client.`,
        href: "/espace-client", entityType: "document", entityId: before[0].id,
      });
    }
    return { ok: true as const };
  });

export const deleteProjectDocument = createServerFn({ method: "POST" })
  .middleware([authMiddleware]).validator(documentInput)
  .handler(async ({ data, context }) => {
    await staff(context.userId);
    const sql = await getSql();
    const rows = await sql<{ storage_path: string }>`
      select storage_path from project_documents where id = ${data.documentId} and deleted_at is null limit 1
    `;
    if (!rows[0]) throw new Error("Document introuvable.");
    const storage = await import("@/lib/project-document-storage.server");
    await storage.deleteProjectDocumentObject(rows[0].storage_path);
    await sql`update project_documents set deleted_at = now() where id = ${data.documentId}`;
    return { ok: true as const };
  });
