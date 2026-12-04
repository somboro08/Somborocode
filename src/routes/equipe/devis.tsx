import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { createQuote, sendQuote } from "@/lib/quote-actions";
import { listClientAccounts } from "@/lib/team-project-actions";

type Client = { id: string; display_name: string; email: string; linked: boolean };
type DraftItem = { description: string; quantity: string; unitPrice: string };
export const Route = createFileRoute("/equipe/devis")({ component: TeamQuotesPage });

function TeamQuotesPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [introduction, setIntroduction] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [items, setItems] = useState<DraftItem[]>([{ description: "", quantity: "1", unitPrice: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { let active = true; listClientAccounts().then((rows) => { if (active) { setClients(rows); if (rows[0]) setClientId(rows[0].id); } }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Chargement des clients impossible."); }); return () => { active = false; }; }, []);
  const total = items.reduce((sum, item) => sum + Math.round(Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(null); setNotice(null);
    try {
      const result = await createQuote({ data: { clientId, title, introduction: introduction || undefined, validUntil: validUntil || undefined, items: items.map((item) => ({ description: item.description, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice) })) } });
      setNotice(`Brouillon ${result.reference} créé. Vous pouvez le transmettre au client depuis sa fiche.`);
      setTitle(""); setIntroduction(""); setValidUntil(""); setItems([{ description: "", quantity: "1", unitPrice: "" }]);
    } catch (err) { setError(err instanceof Error ? err.message : "Création du devis impossible."); }
    finally { setBusy(false); }
  }
  return <main className="page-wrap-wide py-10">
    <header><p className="font-mono text-xs uppercase tracking-[0.2em] text-lime">Espace équipe</p><h1 className="mt-3 font-display text-3xl">Devis et propositions</h1><p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist">Préparez une proposition commerciale détaillée en FCFA. Les montants sont calculés côté serveur et le devis reste un brouillon jusqu'à sa transmission.</p></header>
    {error ? <p role="alert" className="mt-6 rounded-lg border border-danger/30 p-4 text-sm text-danger">{error}</p> : null}
    {notice ? <p role="status" className="mt-6 rounded-lg border border-lime/30 p-4 text-sm text-lime">{notice}</p> : null}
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
