import { createFileRoute } from "@tanstack/react-router";
import { requireUserId } from "@/lib/auth/verify.server";
import { requireStaff } from "@/lib/auth/require-staff.server";
import { getSql } from "@/lib/db";
import { uploadProjectDocument } from "@/lib/project-document-storage.server";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = new Map([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
]);
function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
function validSignature(bytes: Uint8Array, type: string) {
  if (type === "application/pdf") return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  if (type === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/png") return [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v);
  if (type.endsWith("wordprocessingml.document") || type.endsWith("spreadsheetml.sheet")) return bytes[0] === 80 && bytes[1] === 75;
  return false;
}
function safeFilename(value: string) {
  const leaf = value.split(/[\\/]/).pop() ?? "document";
  return leaf.normalize("NFKC").replace(/[^\p{L}\p{N}._ -]/gu, "_").trim().slice(0, 150) || "document";
}

export const Route = createFileRoute("/api/project-documents")({
  server: { handlers: {
    POST: async ({ request }) => {
      try {
        const contentLength = Number(request.headers.get("content-length") ?? 0);
        if (contentLength > MAX_BYTES + 64 * 1024) return json({ error: "La requête dépasse la taille autorisée." }, 413);
        const site = request.headers.get("sec-fetch-site");
        if (site && !["same-origin", "none"].includes(site)) return json({ error: "Requête refusée." }, 403);
        const userId = await requireUserId(request.headers.get("authorization")?.replace(/^Bearer\s+/i, ""));
        await requireStaff(userId);
        const form = await request.formData();
        const projectId = String(form.get("projectId") ?? "");
        const file = form.get("file");
        if (!projectId || !(file instanceof File)) return json({ error: "Projet ou fichier manquant." }, 400);
        if (file.size < 1 || file.size > MAX_BYTES) return json({ error: "Le fichier doit peser au maximum 10 Mo." }, 413);
        const extension = TYPES.get(file.type);
        const extensionMatches = extension === ".jpg"
          ? /\.jpe?g$/i.test(file.name)
          : Boolean(extension && file.name.toLowerCase().endsWith(extension));
        if (!extension || !extensionMatches) return json({ error: "Format refusé. Utilisez PDF, JPEG, PNG, DOCX ou XLSX." }, 415);
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!validSignature(bytes, file.type)) return json({ error: "Le contenu ne correspond pas au format déclaré." }, 415);
        const sql = await getSql();
        const project = await sql<{ id: string }>`select id from projects where id = ${projectId} limit 1`;
        if (!project[0]) return json({ error: "Projet introuvable." }, 404);
        const id = globalThis.crypto.randomUUID();
        const storagePath = projectId + "/" + id + extension;
        const filename = safeFilename(file.name);
        await uploadProjectDocument(storagePath, bytes, file.type);
        try {
          await sql`
            insert into project_documents
              (id, project_id, uploaded_by, storage_path, original_name, content_type, byte_size, visibility)
            values
              (${id}, ${projectId}, ${userId}, ${storagePath}, ${filename}, ${file.type}, ${file.size}, 'team')
          `;
        } catch (error) {
          await fetch(process.env.SUPABASE_URL?.replace(/\/+$/, "") + "/storage/v1/object/project-documents/" + storagePath.split("/").map(encodeURIComponent).join("/"), {
            method: "DELETE",
            headers: { apikey: process.env.SUPABASE_SECRET_KEY ?? "", Authorization: "Bearer " + (process.env.SUPABASE_SECRET_KEY ?? "") },
          }).catch(() => undefined);
          throw error;
        }
        await sql`update projects set updated_at = now() where id = ${projectId}`;
        return json({ id, filename });
      } catch (error) {
        const status = (error as { status?: number })?.status;
        if (status === 401) return json({ error: "Connexion requise." }, 401);
        if (status === 403) return json({ error: "Accès réservé à l'équipe." }, 403);
        console.error("[project-documents] upload failed", error);
        return json({ error: error instanceof Error ? error.message : "Échec de l'envoi du document." }, 500);
      }
    },
  } },
});
