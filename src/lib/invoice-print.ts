export type PrintableInvoice = {
  invoice_number: string;
  title: string;
  client_name: string;
  client_email: string;
  project_title: string | null;
  currency: string;
  subtotal: number;
  tax_rate_bps: number;
  tax_amount: number;
  total: number;
  status: "draft" | "issued" | "paid" | "void";
  issue_date: string | null;
  due_date: string | null;
  items: Array<{ description: string; quantity: number; unit_price: number; line_total: number }>;
};
export type InvoiceSeller = {
  legalName: string;
  address: string;
  email: string;
  phone: string | null;
  taxId: string | null;
};

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}
const money = (value: number) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "XOF", maximumFractionDigits: 0,
}).format(Number(value));
function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(value));
}

/** Opens an invoice preview; issuing is guarded server-side by the billing profile configuration. */
export function printInvoice(invoice: PrintableInvoice, seller: InvoiceSeller) {
  const popup = window.open("", "_blank", "width=900,height=720");
  if (!popup) throw new Error("Autorisez les fenêtres contextuelles pour imprimer la facture.");
  const rows = invoice.items.map((item) => `
    <tr><td>${escapeHtml(item.description)}</td><td class="number">${escapeHtml(item.quantity)}</td>
    <td class="number">${escapeHtml(money(Number(item.unit_price)))}</td>
    <td class="number">${escapeHtml(money(Number(item.line_total)))}</td></tr>`).join("");
  const status = invoice.status === "paid" ? "Payée" : invoice.status === "void" ? "Annulée" : invoice.status === "draft" ? "Brouillon — non émise" : "Émise";
  popup.document.open();
  popup.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escapeHtml(invoice.invoice_number)} — ${escapeHtml(invoice.title)}</title>
    <style>
      *{box-sizing:border-box}body{margin:0;padding:42px;color:#171717;font:14px/1.55 Arial,sans-serif}
      header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #171717;padding-bottom:22px}
      h1{font-size:26px;margin:24px 0 8px}h2{font-size:14px;margin:0 0 8px}.muted{color:#666}
      .meta{margin:24px 0;display:grid;grid-template-columns:1fr 1fr;gap:16px}.panel{background:#f5f5f2;padding:16px;border-radius:8px}
      table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #ddd}
      th{font-size:11px;text-transform:uppercase;color:#666}.number{text-align:right;white-space:nowrap}
      .total{margin:24px 0 0 auto;max-width:360px}.total div{display:flex;justify-content:space-between;padding:5px 0}
      .grand{border-top:2px solid #171717;margin-top:8px;padding-top:12px!important;font-size:19px;font-weight:bold}
      footer{margin-top:50px;border-top:1px solid #ddd;padding-top:14px;color:#777;font-size:11px}
      @media print{body{padding:18mm}@page{size:A4;margin:0}}
    </style></head><body>
    <header><div><strong>${escapeHtml(seller.legalName)}</strong><div class="muted">${escapeHtml(seller.address).replace(/\n/g,"<br>")}</div>
      <div class="muted">${escapeHtml(seller.email)} ${seller.phone ? " · "+escapeHtml(seller.phone) : ""}</div>
      ${seller.taxId ? `<div class="muted">Identifiant fiscal : ${escapeHtml(seller.taxId)}</div>` : ""}</div>
      <div style="text-align:right"><strong>FACTURE</strong><div>${escapeHtml(invoice.invoice_number)}</div><div class="muted">Émise le : ${escapeHtml(formatDate(invoice.issue_date))}</div><div class="muted">Échéance : ${escapeHtml(formatDate(invoice.due_date))}</div><div class="muted">${status}</div></div></header>
    <h1>${escapeHtml(invoice.title)}</h1>
    <div class="meta"><div class="panel"><h2>Facturé à</h2>${escapeHtml(invoice.client_name)}<br>${escapeHtml(invoice.client_email)}</div>
      <div class="panel"><h2>Projet</h2>${escapeHtml(invoice.project_title ?? "Non associé")}<br>Devise : XOF</div></div>
    <table><thead><tr><th>Prestation</th><th class="number">Qté</th><th class="number">Prix unitaire</th><th class="number">Montant</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="total"><div><span>Sous-total</span><span>${escapeHtml(money(invoice.subtotal))}</span></div>
      <div><span>Taxe (${(invoice.tax_rate_bps / 100).toFixed(2)} %)</span><span>${escapeHtml(money(invoice.tax_amount))}</span></div>
      <div class="grand"><span>Total à régler</span><span>${escapeHtml(money(invoice.total))}</span></div></div>
    <footer>Document généré depuis Somboro-code. Conservez cette facture pour vos dossiers. Les informations fiscales doivent être vérifiées avant émission.</footer>
    <script>window.onload=()=>{window.focus();window.print()}</script></body></html>`);
  popup.document.close();
}
