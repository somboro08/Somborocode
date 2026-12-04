import { env } from "@/lib/env.server";

export const PROJECT_DOCUMENT_BUCKET = "project-documents";
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

function storageConfig() {
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SECRET_KEY");
  if (!url || !key) throw new Error("Stockage indisponible : configurez SUPABASE_URL et SUPABASE_SECRET_KEY côté serveur.");
  return { baseUrl: url.replace(/\/+$/, ""), key };
}
async function storageRequest(path: string, init: RequestInit) {
  const { baseUrl, key } = storageConfig();
  const response = await fetch(baseUrl + "/storage/v1/" + path, {
    ...init,
    headers: { apikey: key, Authorization: "Bearer " + key, ...init.headers },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("Supabase Storage (" + response.status + "): " + detail.slice(0, 240));
  }
  return response;
}
function encodedPath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}
export async function uploadProjectDocument(path: string, bytes: Uint8Array, contentType: string) {
  if (bytes.byteLength < 1 || bytes.byteLength > MAX_DOCUMENT_BYTES) throw new Error("Fichier invalide ou supérieur à 10 Mo.");
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  await storageRequest("object/" + PROJECT_DOCUMENT_BUCKET + "/" + encodedPath(path), {
    method: "POST", headers: { "Content-Type": contentType, "x-upsert": "false" }, body,
  });
}
export async function deleteProjectDocumentObject(path: string) {
  await storageRequest("object/" + PROJECT_DOCUMENT_BUCKET + "/" + encodedPath(path), { method: "DELETE" });
}
export async function createProjectDocumentSignedUrl(path: string, filename: string) {
  const response = await storageRequest("object/sign/" + PROJECT_DOCUMENT_BUCKET + "/" + encodedPath(path), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 300, download: filename }),
  });
  const result = await response.json() as { signedURL?: string; signedUrl?: string };
  const signedPath = result.signedURL ?? result.signedUrl;
  if (!signedPath) throw new Error("Supabase n'a pas retourné de lien de téléchargement.");
  const { baseUrl } = storageConfig();
  return signedPath.startsWith("http") ? signedPath : baseUrl + "/storage/v1" + (signedPath.startsWith("/") ? "" : "/") + signedPath;
}
