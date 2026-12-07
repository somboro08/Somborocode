import { useEffect, useState } from "react";
import { listMyInvoices } from "@/lib/invoice-actions";
import { printInvoice } from "@/lib/invoice-print";

type InvoiceData = Awaited<ReturnType<typeof listMyInvoices>>;
type Invoice = InvoiceData["invoices"][number];
const money = (value: number) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "XOF", maximumFractionDigits: 0,
}).format(Number(value));
const statusLabel: Record<Invoice["status"], string> = {
  draft: "Brouillon", issued: "À régler", paid: "Payée", void: "Annulée",
};
function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value));
}

export function ClientInvoices() {
  const [data, setData] = useState<InvoiceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    listMyInvoices()
      .then((result) => { if (active) setData(result); })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Chargement des factures impossible."); });
    return () => { active = false; };
  }, []);

  return <section className="mt-10">
    <div className="flex items-end justify-between gap-3">
      <div><p className="font-mono text-xs uppercase tracking-[0.18em] text-lime">Documents financiers</p><h2 className="mt-2 font-display text-2xl">Vos factures</h2></div>
      <span className="text-xs text-mist">{data?.invoices.length ?? "—"} facture(s)</span>
    </div>
    {error ? <p role="alert" className="mt-4 rounded-lg border border-danger/30 p-3 text-sm text-danger">{error}</p> : null}
    {!data && !error ? <p className="mt-4 text-sm text-mist">Chargement des factures…</p> : null}
    {data?.invoices.length === 0 ? <p className="mt-4 rounded-xl border border-paper/10 p-5 text-sm text-mist">Aucune facture ne vous a encore été transmise.</p> : null}
    <div className="mt-4 grid gap-4">
      {data?.invoices.map((invoice) => (
        <article key={invoice.id} className="rounded-xl border border-paper/10 bg-ink-soft p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="font-mono text-xs text-lime">{invoice.invoice_number}</p><h3 className="mt-2 font-display text-xl">{invoice.title}</h3><p className="mt-1 text-xs text-mist">{invoice.project_title ?? "Prestation"} · {statusLabel[invoice.status]}</p></div>
            {(invoice.seller ?? data?.billingProfile) ? <button type="button" onClick={() => { try { printInvoice(invoice, invoice.seller ?? data!.billingProfile!); } catch (err) { setError(err instanceof Error ? err.message : "Impression impossible."); } }} className="h-9 rounded-full border border-lime/40 px-4 text-xs text-lime">Imprimer / PDF</button> : null}
          </div>
          <div className="mt-4 grid gap-2 border-y border-paper/10 py-3 text-sm">
            {invoice.items.map((item) => <div key={item.id} className="flex justify-between gap-3"><span className="text-mist">{item.description} × {item.quantity}</span><span className="shrink-0">{money(Number(item.line_total))}</span></div>)}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-mist">Échéance : {formatDate(invoice.due_date)}</span><strong className="font-display text-xl">{money(Number(invoice.total))}</strong></div>
          {invoice.status === "issued" ? <p className="mt-3 text-xs text-mist">Cette facture est émise et reste à régler. Les moyens de paiement en ligne seront disponibles après activation d'un prestataire.</p> : null}
          {invoice.status === "paid" ? <p className="mt-3 text-xs text-lime">Paiement confirmé.</p> : null}
          {invoice.status === "void" ? <p className="mt-3 text-xs text-mist">Cette facture a été annulée.</p> : null}
        </article>
      ))}
    </div>
  </section>;
}
