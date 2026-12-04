export type PrintableQuote = {
  reference: string;
  title: string;
  introduction?: string | null;
  client_name?: string;
  project_title?: string | null;
  valid_until?: string | null;
  subtotal: number;
  items: Array<{ description: string; quantity: number; unit_price: number; line_total: number }>;
};

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}
const money = (value: number) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "XOF", maximumFractionDigits: 0,
}).format(Number(value));

/** Opens a print-ready quote. The browser's print dialog can save it as PDF. */
export function printQuote(quote: PrintableQuote) {
  const popup = window.open("", "_blank", "width=900,height=720");
  if (!popup) throw new Error("Autorisez les fenêtres contextuelles pour imprimer le devis.");
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date());
  const validUntil = quote.valid_until
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(quote.valid_until))
    : "Non précisée";
  const rows = quote.items.map((item) => `
    <tr><td>${escapeHtml(item.description)}</td>
      <td class="number">${escapeHtml(item.quantity)}</td>
      <td class="number">${escapeHtml(money(Number(item.unit_price)))}</td>
      <td class="number">${escapeHtml(money(Number(item.line_total)))}</td></tr>`).join("");
  popup.document.open();
  popup.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escapeHtml(quote.reference)} — ${escapeHtml(quote.title)}</title>
    <style>
      *{box-sizing:border-box}body{margin:0;padding:48px;color:#171717;font:14px/1.55 Arial,sans-serif}
      header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #171717;padding-bottom:22px}
      h1{font-size:26px;margin:24px 0 8px}h2{font-size:16px;margin:0 0 8px}
      .muted{color:#666}.meta{margin:24px 0;display:grid;grid-template-columns:1fr 1fr;gap:16px}
      .panel{background:#f5f5f2;padding:16px;border-radius:8px}
      table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #ddd}
      th{font-size:11px;text-transform:uppercase;color:#666}.number{text-align:right;white-space:nowrap}
      .total{margin:24px 0 0 auto;max-width:320px;display:flex;justify-content:space-between;font-size:18px;font-weight:bold;border-top:2px solid #171717;padding-top:14px}
      footer{margin-top:60px;padding-top:14px;border-top:1px solid #ddd;color:#777;font-size:11px}
      @media print{body{padding:18mm}@page{size:A4;margin:0}}
    </style></head><body>
    <header><div><strong>SOMBORO-CODE</strong><div class="muted">Proposition commerciale</div></div>
      <div style="text-align:right"><strong>${escapeHtml(quote.reference)}</strong><div class="muted">Émis le ${escapeHtml(date)}</div></div></header>
    <h1>${escapeHtml(quote.title)}</h1>
    ${quote.introduction ? `<p>${escapeHtml(quote.introduction).replace(/\n/g, "<br>")}</p>` : ""}
    <div class="meta"><div class="panel"><h2>Client</h2>${escapeHtml(quote.client_name ?? "Client")}</div>
      <div class="panel"><h2>Informations</h2><div>Projet : ${escapeHtml(quote.project_title ?? "—")}</div><div>Valable jusqu'au : ${escapeHtml(validUntil)}</div></div></div>
    <table><thead><tr><th>Prestation</th><th class="number">Qté</th><th class="number">Prix unitaire</th><th class="number">Montant</th></tr></thead>
      <tbody>${rows}</tbody></table>
    <div class="total"><span>Total (FCFA)</span><span>${escapeHtml(money(Number(quote.subtotal)))}</span></div>
    <footer>Document généré depuis l'espace Somboro-code. Les montants sont exprimés en francs CFA (XOF).</footer>
    <script>window.onload=()=>{window.focus();window.print()}</script>
    </body></html>`);
  popup.document.close();
}
