import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from "@/lib/notification-actions";

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(date);
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [nextItems, count] = await Promise.all([listNotifications({ data: { limit: 30 } }), getUnreadNotificationCount()]);
      setItems(nextItems);
      setUnread(count);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger les notifications.");
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function markOne(item: AppNotification) {
    if (item.read_at) return;
    try {
      await markNotificationRead({ data: { notificationId: item.id } });
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read_at: new Date().toISOString() } : entry));
      setUnread((count) => Math.max(0, count - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de marquer la notification comme lue.");
    }
  }

  async function markAll() {
    setLoading(true);
    try {
      await markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
      setUnread(0);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de mettre à jour les notifications.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => { setOpen((value) => !value); if (!open) void refresh(); }}
        aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"}
        aria-expanded={open}
        className="relative grid size-9 place-items-center rounded-full border border-paper/15 text-mist transition hover:border-lime/50 hover:text-paper">
        <Bell size={17} />
        {unread > 0 ? <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-semibold text-ink">{unread > 99 ? "99+" : unread}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-50 w-[min(92vw,390px)] overflow-hidden rounded-xl border border-paper/15 bg-ink-soft shadow-2xl">
          <div className="flex items-center justify-between border-b border-paper/10 px-4 py-3">
            <div><p className="text-sm font-medium">Notifications</p><p className="mt-0.5 text-xs text-mist">{unread} non lue(s)</p></div>
            <button type="button" onClick={() => void markAll()} disabled={loading || unread === 0}
              className="inline-flex items-center gap-1.5 text-xs text-lime hover:underline disabled:opacity-40"><CheckCheck size={14} /> Tout lire</button>
          </div>
          {error ? <p role="alert" className="px-4 py-3 text-xs text-danger">{error}</p> : null}
          <div className="max-h-[min(65vh,460px)] overflow-y-auto">
            {items.length === 0 && !error ? <p className="px-4 py-8 text-center text-sm text-mist">Aucune notification pour le moment.</p> : null}
            {items.map((item) => (
              <div key={item.id} className={`border-b border-paper/5 px-4 py-3 last:border-0 ${item.read_at ? "" : "bg-lime/5"}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${item.read_at ? "bg-paper/20" : "bg-lime"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-mist">{item.body}</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="text-[10px] text-mist">{formatTime(item.created_at)}</span>
                      {item.href ? <a href={item.href} onClick={() => void markOne(item)} className="inline-flex items-center gap-1 text-xs text-lime hover:underline">Ouvrir <ExternalLink size={11} /></a> :
                        !item.read_at ? <button type="button" onClick={() => void markOne(item)} className="text-xs text-lime hover:underline">Marquer comme lue</button> : null}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-paper/10 px-4 py-2 text-right">
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-mist hover:text-paper">Fermer</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
