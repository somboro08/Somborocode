import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  listClientProjectMessages,
  listTeamProjectMessages,
  sendClientProjectMessage,
  sendTeamProjectMessage,
  type ProjectMessage,
} from "@/lib/project-message-actions";

type Props = { projectId: string; mode: "client" | "team" };

function formatMessageDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/** Shared project conversation UI; authorization remains in server functions. */
export function ProjectConversation({ projectId, mode }: Props) {
  const [messages, setMessages] = useState<ProjectMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const rows = mode === "client"
      ? await listClientProjectMessages({ data: { projectId } })
      : await listTeamProjectMessages({ data: { projectId } });
    setMessages(rows);
  }, [mode, projectId]);

  useEffect(() => {
    let active = true;
    const load = mode === "client"
      ? listClientProjectMessages({ data: { projectId } })
      : listTeamProjectMessages({ data: { projectId } });
    load.then((rows) => { if (active) setMessages(rows); })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Chargement des messages impossible."); });
    return () => { active = false; };
  }, [mode, projectId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true); setError(null);
    try {
      if (mode === "client") await sendClientProjectMessage({ data: { projectId, body } });
      else await sendTeamProjectMessage({ data: { projectId, body } });
      setDraft("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi du message impossible.");
    } finally { setBusy(false); }
  }

  return (
    <section className="mt-6 border-t border-paper/10 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Échanges sur le projet</h3>
        <span className="text-xs text-mist">Messages partagés</span>
      </div>
      {messages === null ? <p className="mt-3 text-xs text-mist">Chargement des échanges…</p> : null}
      {messages?.length === 0 ? <p className="mt-3 rounded-lg bg-paper/5 p-3 text-xs text-mist">Aucun message pour le moment. Vous pouvez démarrer la conversation.</p> : null}
      {messages?.length ? (
        <ol className="mt-3 grid max-h-80 gap-3 overflow-y-auto">
          {messages.map((message) => {
            const mine = (mode === "client" && message.senderRole === "client") || (mode === "team" && message.senderRole === "staff");
            return (
              <li key={message.id} className={`max-w-[92%] rounded-xl p-3 ${mine ? "ml-auto bg-lime/10" : "bg-paper/5"}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="text-xs font-medium">{mine ? "Vous" : message.senderName}</p>
                  <time className="text-[10px] text-mist" dateTime={message.createdAt}>{formatMessageDate(message.createdAt)}</time>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
              </li>
            );
          })}
        </ol>
      ) : null}
      {error ? <p role="alert" className="mt-3 text-xs text-danger">{error}</p> : null}
      <form onSubmit={onSubmit} className="mt-4 grid gap-2">
        <label htmlFor={`project-message-${projectId}`} className="sr-only">Votre message</label>
        <textarea id={`project-message-${projectId}`} value={draft} onChange={(event) => setDraft(event.target.value)}
          maxLength={4000} rows={3} required placeholder="Écrivez votre message…"
          className="w-full rounded-lg border border-paper/15 bg-ink px-3 py-3 text-sm text-paper outline-none focus:border-lime"/>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-mist">{draft.length}/4000</span>
          <button disabled={busy || !draft.trim()} className="h-9 rounded-full bg-lime px-4 text-xs font-semibold text-ink disabled:opacity-40">
            {busy ? "Envoi…" : "Envoyer"}
          </button>
        </div>
      </form>
    </section>
  );
}
