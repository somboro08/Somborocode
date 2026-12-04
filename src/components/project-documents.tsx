import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getBearerToken } from "@/lib/auth/client";
import { getBearerToken } from "@/lib/auth/client";
import {
  deleteProjectDocument,
  getProjectDocumentDownloadUrl,
  listMyProjectDocuments,
  listTeamProjectDocuments,
  setProjectDocumentVisibility,
  type ProjectDocument,
} from "@/lib/project-document-actions";

type Props = { projectId: string; mode: "team" | "client" };

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " o";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " Ko";
  return (bytes / (1024 * 1024)).toFixed(1) + " Mo";
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value));
}

export function ProjectDocuments({ projectId, mode }: Props) {
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const rows = mode === "team"
      ? await listTeamProjectDocuments({ data: { projectId } })
      : await listMyProjectDocuments();
    setDocuments(rows.filter((row) => row.project_id === projectId));
  }, [mode, projectId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    (mode === "team" ? listTeamProjectDocuments({ data: { projectId } }) : listMyProjectDocuments())
      .then((rows) => { if (active) setDocuments(rows.filter((row) => row.project_id === projectId)); })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Chargement des documents impossible."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, projectId]);

  async function onUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("document") as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) { setError("Sélectionnez un fichier."); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      const payload = new FormData();
      payload.set("projectId", projectId);
      payload.set("file", file);
      const token = getBearerToken();
      const response = await fetch("/api/project-documents", { method: "POST", body: payload, headers: token ? { Authorization: "Bearer " + token } : undefined });
      const result = await response.json() as { error?: string; filename?: string };
      if (!response.ok) throw new Error(result.error || "Envoi du document impossible.");
      form.reset();
      await reload();
      setNotice("Document ajouté : " + (result.filename ?? file.name) + ". Il est privé par défaut.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi du document impossible.");
    } finally { setBusy(false); }
  }

  async function onDownload(documentId: string) {
    setBusy(true); setError(null);
    try {
      const result = await getProjectDocumentDownloadUrl({ data: { documentId } });
      window.location.assign(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Téléchargement impossible.");
    } finally { setBusy(false); }
  }

  async function onVisibility(documentId: string, visibility: "team" | "client") {
    setBusy(true); setError(null); setNotice(null);
    try {
      await setProjectDocumentVisibility({ data: { documentId, visibility } });
      await reload();
      setNotice(visibility === "client" ? "Document rendu visible au client." : "Document réservé à l'équipe.");
    } catch (err) { setError(err instanceof Error ? err.message : "Modification impossible."); }
    finally { setBusy(false); }
  }

  async function onDelete(documentId: string) {
    if (!window.confirm("Supprimer définitivement ce document ?")) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await deleteProjectDocument({ data: { documentId } });
      await reload();
      setNotice("Document supprimé.");
    } catch (err) { setError(err instanceof Error ? err.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }

  return (
    <section className="mt-5 border-t border-paper/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Documents du projet</h3>
        <span className="text-xs text-mist">{documents.length} fichier(s)</span>
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg border border-danger/30 p-3 text-xs text-danger">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 rounded-lg border border-lime/30 p-3 text-xs text-lime">{notice}</p> : null}
      {loading ? <p className="mt-3 text-xs text-mist">Chargement des documents…</p> : null}
      {!loading && documents.length === 0 ? <p className="mt-3 text-xs text-mist">Aucun document disponible.</p> : null}
      {documents.length ? (
        <ul className="mt-3 grid gap-2">
          {documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-paper/5 p-3">
              <div className="min-w-0">
                <p className="break-words text-sm">{document.original_name}</p>
                <p className="mt-1 text-xs text-mist">{formatSize(Number(document.byte_size))} · {formatDate(document.created_at)}{mode === "team" ? (document.visibility === "client" ? " · Visible client" : " · Interne") : ""}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={busy} onClick={() => void onDownload(document.id)} className="rounded-full border border-lime/40 px-3 py-1.5 text-xs text-lime disabled:opacity-40">Télécharger</button>
                {mode === "team" ? <>
                  <button type="button" disabled={busy} onClick={() => void onVisibility(document.id, document.visibility === "client" ? "team" : "client")} className="rounded-full border border-paper/15 px-3 py-1.5 text-xs text-mist disabled:opacity-40">{document.visibility === "client" ? "Retirer du client" : "Partager au client"}</button>
                  <button type="button" disabled={busy} onClick={() => void onDelete(document.id)} className="rounded-full border border-danger/30 px-3 py-1.5 text-xs text-danger disabled:opacity-40">Supprimer</button>
                </> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {mode === "team" ? (
        <form onSubmit={onUpload} className="mt-4 grid gap-2 rounded-lg border border-paper/10 p-3">
          <label className="text-xs text-mist" htmlFor={"project-document-" + projectId}>Ajouter un document (PDF, JPEG, PNG, DOCX, XLSX — 10 Mo maximum)</label>
          <input id={"project-document-" + projectId} name="document" type="file" required accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} className="block w-full text-xs text-mist file:mr-3 file:rounded-full file:border-0 file:bg-paper/10 file:px-3 file:py-2 file:text-xs file:text-paper"/>
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="h-9 rounded-full bg-lime px-4 text-xs font-semibold text-ink disabled:opacity-50">{busy ? "Traitement…" : "Envoyer le document"}</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
