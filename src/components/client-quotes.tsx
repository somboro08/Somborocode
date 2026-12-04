import { useEffect, useState } from "react";
import { listMyQuotes, respondToQuote } from "@/lib/quote-actions";
import { printQuote } from "@/lib/quote-print";

type Quote = Awaited<ReturnType<typeof listMyQuotes>>[number];
const money = (value: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", maximumFractionDigits: 0 }).format(Number(value));

export function ClientQuotes() {
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  async function reload() { setQuotes(await listMyQuotes()); }
  useEffect(() => { let active = true; listMyQuotes().then((items) => { if (active) setQuotes(items); }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Chargement des devis impossible."); }); return () => { active = false; }; }, []);
  async function decide(quoteId: string, decision: "accepted" | "rejected") {
    setBusy(quoteId); setError(null); setNotice(null);
    try { await respondToQuote({ data: { quoteId, decision, note: notes[quoteId]?.trim() || undefined } }); await reload(); setNotice(decision === "accepted" ? "Votre acceptation a été enregistrée." : "Votre refus a été enregistré."); }
    catch (err) { setError(err instanceof Error ? err.message : "Votre réponse n'a pas pu être enregistrée."); }
    finally { setBusy(null); }
  }
  return <section className="mt-10">
    <div className="flex items-end justify-between gap-3"><div><p className="font-mono text-xs uppercase tracking-[0.18em] text-lime">Propositions commerciales</p><h2 className="mt-2 font-display text-2xl">Vos devis</h2></div><span className="text-xs text-mist">{quotes?.length ?? "—"} devis</span></div>
    {error ? <p role="alert" className="mt-4 rounded-lg border border-danger/30 p-3 text-sm text-danger">{error}</p> : null}
    {notice ? <p role="status" className="mt-4 rounded-lg border border-lime/30 p-3 text-sm text-lime">{notice}</p> : null}
    {quotes === null ? <p className="mt-4 text-sm text-mist">Chargement des devis…</p> : null}
    {quotes?.length === 0 ? <p className="mt-4 rounded-xl border border-paper/10 p-5 text-sm text-mist">Aucun devis ne vous a encore été transmis.</p> : null}
    <div className="mt-4 grid gap-4">{quotes?.map((quote) => <article key={quote.id} className="rounded-xl border border-paper/10 bg-ink-soft p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-xs text-lime">{quote.reference}</span><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => { try { printQuote({ ...quote }); } catch (err) { setError(err instanceof Error ? err.message : "Impression impossible."); } }} className="rounded-full border border-lime/40 px-3 py-1 text-xs text-lime">Imprimer / PDF</button><span className="rounded-full border border-paper/15 px-3 py-1 text-xs">{quote.status === "sent" ? "En attente de réponse" : quote.status === "accepted" ? "Accepté" : quote.status === "rejected" ? "Refusé" : "Expiré"}</span></div></div>
      <h3 className="mt-3 font-display text-xl">{quote.title}</h3>{quote.project_title ? <p className="mt-1 text-xs text-mist">Projet : {quote.project_title}</p> : null}
      {quote.introduction ? <p className="mt-3 whitespace-pre-wrap text-sm text-mist">{quote.introduction}</p> : null}
      <ul className="mt-4 divide-y divide-paper/10 border-y border-paper/10">{quote.items.map((item) => <li key={item.id} className="flex justify-between gap-4 py-3 text-sm"><span>{item.description} <span className="text-mist">× {item.quantity}</span></span><span className="shrink-0 tabular-nums">{money(Number(item.line_total))}</span></li>)}</ul>
      <div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm text-mist">Total proposé</span><strong className="font-display text-xl tabular-nums">{money(Number(quote.subtotal))}</strong></div>
      {quote.valid_until ? <p className="mt-2 text-xs text-mist">Valable jusqu'au {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(quote.valid_until))}</p> : null}
      {quote.response_note ? <p className="mt-3 rounded-lg bg-paper/5 p-3 text-sm text-mist">Votre commentaire : {quote.response_note}</p> : null}
      {quote.status === "sent" ? <div className="mt-5 grid gap-3"><label className="grid gap-2 text-xs text-mist">Commentaire (facultatif)<textarea maxLength={1000} rows={2} value={notes[quote.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [quote.id]: event.target.value }))} className="rounded-lg border border-paper/15 bg-ink px-3 py-2 text-sm text-paper" placeholder="Une précision ou une question sur cette proposition…"/></label><div className="flex flex-wrap gap-2"><button type="button" disabled={busy === quote.id} onClick={() => void decide(quote.id, "accepted")} className="h-10 rounded-full bg-lime px-5 text-sm font-medium text-ink disabled:opacity-50">Accepter le devis</button><button type="button" disabled={busy === quote.id} onClick={() => void decide(quote.id, "rejected")} className="h-10 rounded-full border border-paper/20 px-5 text-sm disabled:opacity-50">Refuser</button></div></div> : null}
      {quote.status === "accepted" ? <p className="mt-4 text-xs text-lime">Acceptation enregistrée. L'équipe reviendra vers vous pour la suite.</p> : null}
    </article>)}</div>
  </section>;
}
