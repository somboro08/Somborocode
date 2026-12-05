import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { createQuote, listTeamQuotes, sendQuote } from "@/lib/quote-actions";
import { printQuote } from "@/lib/quote-print";
import { listClientAccounts } from "@/lib/team-project-actions";

type Client = { id: string; display_name: string; email: string; linked: boolean };
type DraftItem = { description: string; quantity: string; unitPrice: string };
type QuoteRow = Awaited<ReturnType<typeof listTeamQuotes>>[number];
export const Route = createFileRoute("/equipe/devis")({ component: TeamQuotesPage });

function TeamQuotesPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [introduction, setIntroduction] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [items, setItems] = useState<DraftItem[]>([{ description: "", quantity: "1", unitPrice: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { let active = true; Promise.all([listClientAccounts(), listTeamQuotes()]).then(([rows, quoteRows]) => { if (active) { setClients(rows); setQuotes(quoteRows); if (rows[0]) setClientId(rows[0].id); } }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Chargement des données impossible."); }); return () => { active = false; }; }, []);
  const total = items.reduce((sum, item) => sum + Math.round(Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(null); setNotice(null);
    try {
      const result = await createQuote({ data: { clientId, title, introduction: introduction || undefined, validUntil: validUntil || undefined, items: items.map((item) => ({ description: item.description, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice) })) } });
      setNotice(`Brouillon ${result.reference} créé. Il apparaît dans la liste ci-dessous.`);
      setQuotes(await listTeamQuotes());
      setTitle(""); setIntroduction(""); setValidUntil(""); setItems([{ description: "", quantity: "1", unitPrice: "" }]);
    } catch (err) { setError(err instanceof Error ? err.message : "Création du devis impossible."); }
    finally { setBusy(false); }
  }
  async function transmit(quoteId: string) { setBusy(true); setError(null); setNotice(null); try { await sendQuote({ data: { quoteId } }); setQuotes(await listTeamQuotes()); setNotice("Devis transmis à l’espace client."); } catch (err) { setError(err instanceof Error ? err.message : "Transmission du devis impossible."); } finally { setBusy(false); } }
  return <main className="page-wrap-wide py-10">
    <header><p className="font-mono text-xs uppercase tracking-[0.2em] text-lime">Espace équipe</p><h1 className="mt-3 font-display text-3xl">Devis et propositions</h1><p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist">Préparez une proposition commerciale détaillée en FCFA. Les montants sont calculés côté serveur et le devis reste un brouillon jusqu'à sa transmission.</p></header>
    {error ? <p role="alert" className="mt-6 rounded-lg border border-danger/30 p-4 text-sm text-danger">{error}</p> : null}
    {notice ? <p role="status" className="mt-6 rounded-lg border border-lime/30 p-4 text-sm text-lime">{notice}</p> : null}
    <section className="mt-8 max-w-3xl"><h2 className="font-display text-xl">Devis récents</h2><div className="mt-3 grid gap-3">{quotes.map((quote) => <article key={quote.id} className="rounded-xl border border-paper/10 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-mono text-xs text-lime">{quote.reference}</p><p className="mt-1 text-sm font-medium">{quote.title}</p><p className="mt-1 text-xs text-mist">{quote.client_name} · {new Intl.NumberFormat("fr-FR").format(Number(quote.subtotal))} F CFA · {quote.status === "draft" && quote.valid_until && quote.valid_until < new Date().toISOString().slice(0, 10) ? "Brouillon expiré" : quote.status === "draft" ? "Brouillon" : quote.status === "sent" ? "Transmis" : quote.status === "accepted" ? "Accepté" : quote.status === "rejected" ? "Refusé" : "Expiré"}</p>{quote.project_title ? <p className="mt-1 text-xs text-mist">Projet : {quote.project_title}</p> : null}</div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { try { printQuote({ ...quote }); } catch (err) { setError(err instanceof Error ? err.message : "Impression impossible."); } }} className="h-9 rounded-full border border-paper/20 px-4 text-xs text-mist">Imprimer / PDF</button>{quote.status === "draft" ? <button type="button" disabled={busy || Boolean(quote.valid_until && quote.valid_until < new Date().toISOString().slice(0, 10))} onClick={() => void transmit(quote.id)} className="h-9 rounded-full border border-lime/40 px-4 text-xs text-lime disabled:opacity-40">Transmettre au client</button> : null}</div></div><ul className="mt-3 grid gap-1 border-t border-paper/10 pt-3">{quote.items.map((item) => <li key={item.id} className="flex justify-between gap-3 text-xs"><span className="text-mist">{item.description} × {item.quantity}</span><span className="shrink-0 tabular-nums">{new Intl.NumberFormat("fr-FR").format(Number(item.line_total))} F CFA</span></li>)}</ul>{quote.response_note ? <p className="mt-3 rounded-lg bg-paper/5 p-3 text-xs text-mist">Retour du client : {quote.response_note}</p> : null}{quote.responded_at ? <p className="mt-2 text-[11px] text-mist">Réponse reçue le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(quote.responded_at))}</p> : null}</article>)}</div>{quotes.length === 0 ? <p className="mt-3 text-sm text-mist">Aucun devis pour le moment.</p> : null}</section>
    <form onSubmit={(event) => void submit(event)} className="mt-8 max-w-3xl rounded-xl border border-paper/10 bg-ink-soft p-5 sm:p-7">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="grid gap-2 text-sm sm:col-span-2">Client<select required value={clientId} onChange={(event) => setClientId(event.target.value)} className="h-11 rounded-lg border border-paper/15 bg-ink px-3"><option value="">Choisir un client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.display_name} — {client.email}{client.linked ? "" : " (compte non associé)"}</option>)}</select></label>
        <label className="grid gap-2 text-sm sm:col-span-2">Intitulé du devis<input required minLength={3} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className="h-11 rounded-lg border border-paper/15 bg-ink px-3" placeholder="Ex. Conception du site vitrine"/></label>
        <label className="grid gap-2 text-sm sm:col-span-2">Présentation<textarea maxLength={2000} rows={3} value={introduction} onChange={(event) => setIntroduction(event.target.value)} className="rounded-lg border border-paper/15 bg-ink px-3 py-3" placeholder="Contexte, périmètre et conditions…"/></label>
        <label className="grid gap-2 text-sm">Date limite de validité<input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} className="h-11 rounded-lg border border-paper/15 bg-ink px-3"/></label>
      </div>
      <div className="mt-7"><div className="flex items-center justify-between"><h2 className="font-display text-lg">Prestations</h2><button type="button" onClick={() => setItems((current) => [...current, { description: "", quantity: "1", unitPrice: "" }])} disabled={items.length >= 40} className="text-xs text-lime underline">Ajouter une ligne</button></div>
        <div className="mt-3 grid gap-3">{items.map((item, index) => <div key={index} className="grid gap-2 rounded-lg border border-paper/10 p-3 sm:grid-cols-[1fr_90px_140px_auto]"><input aria-label="Description de la prestation" required minLength={2} maxLength={240} value={item.description} onChange={(event) => setItems((current) => current.map((row, i) => i === index ? { ...row, description: event.target.value } : row))} className="h-10 rounded-md border border-paper/15 bg-ink px-3 text-sm" placeholder="Prestation"/><input aria-label="Quantité" type="number" required min="0.01" step="0.01" value={item.quantity} onChange={(event) => setItems((current) => current.map((row, i) => i === index ? { ...row, quantity: event.target.value } : row))} className="h-10 rounded-md border border-paper/15 bg-ink px-3 text-sm" placeholder="Qté"/><input aria-label="Prix unitaire en FCFA" type="number" required min="0" step="1" value={item.unitPrice} onChange={(event) => setItems((current) => current.map((row, i) => i === index ? { ...row, unitPrice: event.target.value } : row))} className="h-10 rounded-md border border-paper/15 bg-ink px-3 text-sm" placeholder="Prix unitaire (FCFA)"/><button type="button" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, i) => i !== index))} className="px-2 text-xs text-mist disabled:opacity-30">Retirer</button></div>)}</div>
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-paper/10 pt-5"><span className="text-sm text-mist">Total estimé (XOF)</span><strong className="font-display text-2xl tabular-nums">{new Intl.NumberFormat("fr-FR").format(total)} F CFA</strong></div>
      <button type="submit" disabled={busy || !clientId || !title.trim() || !Number.isSafeInteger(total) || total < 0} className="mt-6 h-11 rounded-full bg-lime px-6 text-sm font-semibold text-ink disabled:opacity-40">{busy ? "Création…" : "Créer le brouillon"}</button>
    </form>
  </main>;
}
