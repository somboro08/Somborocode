import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  createInvoiceFromAcceptedQuote,
  issueInvoice,
  listAcceptedQuotesWithoutInvoice,
  listTeamInvoices,
  voidInvoice,
} from "@/lib/invoice-actions";
import { printInvoice } from "@/lib/invoice-print";

type QuoteRow = Awaited<ReturnType<typeof listAcceptedQuotesWithoutInvoice>>[number];
type InvoiceData = Awaited<ReturnType<typeof listTeamInvoices>>;
type InvoiceRow = InvoiceData["invoices"][number];

export const Route = createFileRoute("/equipe/factures")({ component: TeamInvoicesPage });

const money = (value: number) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "XOF", maximumFractionDigits: 0,
}).format(Number(value));
const statusLabel: Record<InvoiceRow["status"], string> = {
  draft: "Brouillon", issued: "Émise", paid: "Payée", void: "Annulée",
};
function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value));
}

function TeamInvoicesPage() {
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [billingProfileConfigured, setBillingProfileConfigured] = useState(false);
  const [billingProfile, setBillingProfile] = useState<InvoiceData["billingProfile"]>(null);
  const [quoteId, setQuoteId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [taxRate, setTaxRate] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reload() {
    const [available, data] = await Promise.all([listAcceptedQuotesWithoutInvoice(), listTeamInvoices()]);
    setQuotes(available);
    setInvoices(data.invoices);
    setBillingProfileConfigured(data.billingProfileConfigured);
    setBillingProfile(data.billingProfile);
    setQuoteId((current) => available.some((quote) => quote.id === current) ? current : available[0]?.id ?? "");
  }
  useEffect(() => {
    let active = true;
    Promise.all([listAcceptedQuotesWithoutInvoice(), listTeamInvoices()])
      .then(([available, data]) => {
        if (!active) return;
        setQuotes(available);
        setInvoices(data.invoices);
        setBillingProfileConfigured(data.billingProfileConfigured);
        setBillingProfile(data.billingProfile);
        setQuoteId(available[0]?.id ?? "");
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Chargement des factures impossible.");
      });
    return () => { active = false; };
  }, []);

  async function createDraft(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await createInvoiceFromAcceptedQuote({
        data: { quoteId, dueDate, taxRateBps: Math.round(Number(taxRate) * 100) },
      });
      setNotice(`Brouillon ${result.invoiceNumber} créé — total ${money(result.total)}.`);
      setDueDate(""); setTaxRate("0"); setQuoteId("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création de la facture impossible.");
    } finally { setBusy(false); }
  }

  async function issue(id: string) {
    setBusy(true); setError(null); setNotice(null);
    try {
      await issueInvoice({ data: { invoiceId: id } });
      await reload();
      setNotice("Facture émise et mise à disposition du client.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Émission de la facture impossible.");
    } finally { setBusy(false); }
  }
  async function cancel(id: string) {
    if (!window.confirm("Supprimer ce brouillon de facture ? Une facture déjà émise ne peut pas être annulée depuis cet écran.")) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await voidInvoice({ data: { invoiceId: id } });
      await reload();
      setNotice("Facture annulée.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Annulation impossible.");
    } finally { setBusy(false); }
  }

  return <main className="page-wrap-wide py-10">
    <header>
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-lime">Espace équipe</p>
      <h1 className="mt-3 font-display text-3xl">Facturation</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist">Créez une facture à partir d'un devis accepté. Les montants et les taxes sont calculés côté serveur. Une facture n'est considérée comme payée qu'après confirmation vérifiée d'un prestataire de paiement.</p>
    </header>
    {!billingProfileConfigured ? (
      <section className="mt-6 rounded-xl border border-lime/30 bg-lime/5 p-4 text-sm">
        <p className="font-medium text-lime">Profil de facturation à configurer</p>
        <p className="mt-2 text-mist">Avant d'émettre une facture, ajoutez dans Vercel : <code>BILLING_LEGAL_NAME</code>, <code>BILLING_ADDRESS</code> et <code>BILLING_EMAIL</code>. Vous pouvez aussi définir <code>BILLING_PHONE</code> et <code>BILLING_TAX_ID</code>.</p>
      </section>
    ) : null}
    {error ? <p role="alert" className="mt-6 rounded-lg border border-danger/30 p-4 text-sm text-danger">{error}</p> : null}
    {notice ? <p role="status" className="mt-6 rounded-lg border border-lime/30 p-4 text-sm text-lime">{notice}</p> : null}

    <form onSubmit={(event) => void createDraft(event)} className="mt-8 max-w-3xl rounded-xl border border-paper/10 bg-ink-soft p-5 sm:p-7">
      <h2 className="font-display text-xl">Créer un brouillon depuis un devis accepté</h2>
      <p className="mt-2 text-sm text-mist">Chaque devis accepté ne peut produire qu'une seule facture. Les lignes et montants sont repris du devis d'origine.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm sm:col-span-2">Devis accepté
          <select required value={quoteId} onChange={(event) => setQuoteId(event.target.value)} disabled={busy || quotes.length === 0} className="h-11 rounded-lg border border-paper/15 bg-ink px-3">
            <option value="">Sélectionner un devis</option>
            {quotes.map((quote) => <option key={quote.id} value={quote.id}>{quote.reference} — {quote.client_name} — {money(Number(quote.subtotal))}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm">Date d'échéance
          <input required type="date" min={new Date().toISOString().slice(0, 10)} value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="h-11 rounded-lg border border-paper/15 bg-ink px-3"/>
        </label>
        <label className="grid gap-2 text-sm">Taux de taxe (%)
          <input type="number" min="0" max="100" step="0.01" required value={taxRate} onChange={(event) => setTaxRate(event.target.value)} className="h-11 rounded-lg border border-paper/15 bg-ink px-3"/>
        </label>
      </div>
      <button type="submit" disabled={busy || !quoteId || !dueDate || !Number.isFinite(Number(taxRate))} className="mt-5 h-11 rounded-full bg-lime px-6 text-sm font-semibold text-ink disabled:opacity-40">{busy ? "Création…" : "Créer le brouillon"}</button>
      {quotes.length === 0 ? <p className="mt-3 text-xs text-mist">Aucun devis accepté sans facture. Les devis acceptés apparaîtront ici automatiquement.</p> : null}
    </form>

    <section className="mt-10">
      <h2 className="font-display text-xl">Factures récentes</h2>
      <div className="mt-4 grid gap-3">
        {invoices.map((invoice) => (
          <article key={invoice.id} className="rounded-xl border border-paper/10 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-lime">{invoice.invoice_number}</p>
                <h3 className="mt-1 font-medium">{invoice.title}</h3>
                <p className="mt-1 text-xs text-mist">{invoice.client_name} · {money(Number(invoice.total))} · {statusLabel[invoice.status]}</p>
                <p className="mt-1 text-xs text-mist">Échéance : {formatDate(invoice.due_date)}{invoice.project_title ? ` · ${invoice.project_title}` : ""}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {billingProfile ? <button type="button" onClick={() => { try { printInvoice(invoice, invoice.seller ?? billingProfile); } catch (err) { setError(err instanceof Error ? err.message : "Impression impossible."); } }} className="h-9 rounded-full border border-paper/20 px-4 text-xs text-mist">Imprimer / PDF</button> : null}
                {invoice.status === "draft" ? <button type="button" disabled={busy || !billingProfileConfigured} onClick={() => void issue(invoice.id)} className="h-9 rounded-full border border-lime/40 px-4 text-xs text-lime disabled:opacity-40">Émettre</button> : null}
                {invoice.status === "draft" ? <button type="button" disabled={busy} onClick={() => void cancel(invoice.id)} className="h-9 rounded-full border border-danger/30 px-4 text-xs text-danger disabled:opacity-40">Annuler</button> : null}
              </div>
            </div>
            <ul className="mt-3 grid gap-1 border-t border-paper/10 pt-3">
              {invoice.items.map((item) => <li key={item.id} className="flex justify-between gap-3 text-xs"><span className="text-mist">{item.description} × {item.quantity}</span><span className="shrink-0">{money(Number(item.line_total))}</span></li>)}
            </ul>
            <div className="mt-3 flex justify-end text-xs text-mist">Sous-total {money(Number(invoice.subtotal))} · Taxe {money(Number(invoice.tax_amount))} · <strong className="text-paper">Total {money(Number(invoice.total))}</strong></div>
          </article>
        ))}
      </div>
      {invoices.length === 0 ? <p className="mt-3 text-sm text-mist">Aucune facture pour le moment.</p> : null}
    </section>
  </main>;
}
