import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { env } from "@/lib/env.server";
import { z } from "zod";

const createInput = z.object({
  quoteId: z.string().min(1).max(64),
  dueDate: z.iso.date(),
  taxRateBps: z.number().int().min(0).max(10000).default(0),
});
const idInput = z.object({ invoiceId: z.string().min(1).max(64) });

type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};
type InvoiceRow = {
  id: string;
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
  issued_at: string | null;
  paid_at: string | null;
  payment_reference: string | null;
  notes: string | null;
  created_at: string;
  items: InvoiceItem[];
  seller: BillingProfile | null;
};
type BillingProfile = {
  legalName: string;
  address: string;
  email: string;
  phone: string | null;
  taxId: string | null;
};
type InvoiceQueryRow = Omit<InvoiceRow, "items" | "seller"> & {
  seller_legal_name: string | null;
  seller_address: string | null;
  seller_email: string | null;
  seller_phone: string | null;
  seller_tax_id: string | null;
};

function billingProfile(): BillingProfile | null {
  const legalName = env("BILLING_LEGAL_NAME");
  const address = env("BILLING_ADDRESS");
  const email = env("BILLING_EMAIL");
  if (!legalName || !address || !email) return null;
  return {
    legalName, address, email,
    phone: env("BILLING_PHONE") ?? null,
    taxId: env("BILLING_TAX_ID") ?? null,
  };
}
async function staffSql(userId: string) {
  const { requireStaff } = await import("@/lib/auth/require-staff.server");
  await requireStaff(userId);
  const { getSql } = await import("@/lib/db");
  return getSql();
}
async function getSql() {
  const { getSql: connect } = await import("@/lib/db");
  return connect();
}
function makeId() { return globalThis.crypto.randomUUID(); }
function makeInvoiceNumber() {
  const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `SC-FAC-${day}-${globalThis.crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}
async function attachItems(sql: Awaited<ReturnType<typeof getSql>>, rows: InvoiceQueryRow[]) {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const items = await sql<InvoiceItem & { invoice_id: string }>`
    select id, invoice_id, description, quantity, unit_price, line_total
    from project_invoice_items where invoice_id = any(${ids}::text[])
    order by position asc
  `;
  return rows.map((row) => ({
    ...row,
    seller: row.seller_legal_name && row.seller_address && row.seller_email
      ? {
          legalName: row.seller_legal_name,
          address: row.seller_address,
          email: row.seller_email,
          phone: row.seller_phone,
          taxId: row.seller_tax_id,
        }
      : null,
    items: items.filter((item) => item.invoice_id === row.id),
  }));
}

export const listAcceptedQuotesWithoutInvoice = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await staffSql(context.userId);
    return sql<{
      id: string; reference: string; title: string; client_id: string;
      client_name: string; subtotal: number; project_title: string | null;
    }>`
      select q.id, q.reference, q.title, q.client_id, c.display_name as client_name,
             q.subtotal, p.title as project_title
      from project_quotes q
      inner join client_accounts c on c.id = q.client_id
      left join projects p on p.id = q.project_id
      where q.status = 'accepted'
        and not exists (select 1 from project_invoices i where i.source_quote_id = q.id)
      order by q.responded_at desc nulls last
      limit 100
    `;
  });

/** Create a draft invoice from an accepted quote; amounts are recalculated server-side. */
export const createInvoiceFromAcceptedQuote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const quotes = await sql<{
      id: string; client_id: string; project_id: string | null; title: string;
      subtotal: number; status: string;
    }>`
      select id, client_id, project_id, title, subtotal, status
      from project_quotes where id = ${data.quoteId} limit 1
    `;
    const quote = quotes[0];
    if (!quote || quote.status !== "accepted") throw new Error("Une facture ne peut être créée qu'à partir d'un devis accepté.");
    const existing = await sql<{ id: string }>`select id from project_invoices where source_quote_id = ${quote.id} limit 1`;
    if (existing[0]) throw new Error("Une facture existe déjà pour ce devis.");
    const quoteItems = await sql<{
      id: string; description: string; quantity: number; unit_price: number; line_total: number;
    }>`
      select id, description, quantity, unit_price, line_total
      from project_quote_items where quote_id = ${quote.id} order by position asc
    `;
    if (!quoteItems.length) throw new Error("Le devis accepté ne contient aucune prestation.");
    const subtotal = Number(quote.subtotal);
    const taxAmount = Math.round(subtotal * data.taxRateBps / 10000);
    const total = subtotal + taxAmount;
    if (![subtotal, taxAmount, total].every(Number.isSafeInteger)) throw new Error("Le montant dépasse la limite autorisée.");
    if (data.dueDate < new Date().toISOString().slice(0, 10)) throw new Error("La date d'échéance ne peut pas être dans le passé.");
    const invoiceId = makeId();
    const invoiceNumber = makeInvoiceNumber();
    const items = quoteItems.map((item, position) => ({
      id: makeId(), description: item.description, quantity: item.quantity,
      unit_price: Number(item.unit_price), line_total: Number(item.line_total), position,
    }));
    await sql`
      with created_invoice as (
        insert into project_invoices
          (id, invoice_number, source_quote_id, client_id, project_id, title, subtotal,
           tax_rate_bps, tax_amount, total, due_date, created_by)
        values
          (${invoiceId}, ${invoiceNumber}, ${quote.id}, ${quote.client_id}, ${quote.project_id},
           ${quote.title}, ${subtotal}, ${data.taxRateBps}, ${taxAmount}, ${total},
           ${data.dueDate}, ${context.userId})
        returning id
      )
      insert into project_invoice_items
        (id, invoice_id, description, quantity, unit_price, line_total, position)
      select item.id, created_invoice.id, item.description, item.quantity,
             item.unit_price, item.line_total, item.position
      from created_invoice
      cross join jsonb_to_recordset(${JSON.stringify(items)}::jsonb)
        as item(id text, description text, quantity numeric, unit_price bigint, line_total bigint, position integer)
    `;
    return { id: invoiceId, invoiceNumber, subtotal, taxAmount, total };
  });

export const issueInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    if (!billingProfile()) {
      throw new Error("Complétez BILLING_LEGAL_NAME, BILLING_ADDRESS et BILLING_EMAIL dans l'environnement avant d'émettre une facture.");
    }
    const rows = await sql<{ id: string; client_id: string; invoice_number: string; title: string }>`
      update project_invoices
      set status = 'issued', issue_date = current_date, issued_at = now(), updated_at = now(),
          seller_legal_name = ${billingProfile()!.legalName},
          seller_address = ${billingProfile()!.address},
          seller_email = ${billingProfile()!.email},
          seller_phone = ${billingProfile()!.phone},
          seller_tax_id = ${billingProfile()!.taxId}
      where id = ${data.invoiceId} and status = 'draft'
        and exists (select 1 from client_accounts c where c.id = project_invoices.client_id and c.user_id is not null)
      returning id, client_id, invoice_number, title
    `;
    if (!rows[0]) throw new Error("Facture introuvable, déjà émise ou compte client non associé.");
    const clients = await sql<{ user_id: string | null }>`
      select user_id from client_accounts where id = ${rows[0].client_id} limit 1
    `;
    const notifications = await import("@/lib/notification-actions");
    await notifications.notifyUser({
      recipientUserId: clients[0]?.user_id, actorUserId: context.userId,
      type: "invoice_issued", title: "Nouvelle facture disponible",
      body: `La facture ${rows[0].invoice_number} — ${rows[0].title} est disponible dans votre espace client.`,
      href: "/espace-client", entityType: "invoice", entityId: rows[0].id,
    });
    return { ok: true as const };
  });

export const voidInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const rows = await sql<{ id: string }>`
      update project_invoices set status = 'void', updated_at = now()
      where id = ${data.invoiceId} and status = 'draft'
      returning id
    `;
    if (!rows[0]) throw new Error("Cette facture ne peut pas être annulée.");
    return { ok: true as const };
  });

export const listTeamInvoices = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await staffSql(context.userId);
    const rows = await sql<InvoiceQueryRow>`
      select i.id, i.invoice_number, i.title, c.display_name as client_name, c.email as client_email,
             p.title as project_title, i.currency, i.subtotal, i.tax_rate_bps, i.tax_amount,
             i.total, i.status, i.issue_date, i.due_date, i.issued_at, i.paid_at,
             i.payment_reference, i.notes, i.created_at,
             i.seller_legal_name, i.seller_address, i.seller_email, i.seller_phone, i.seller_tax_id
      from project_invoices i
      inner join client_accounts c on c.id = i.client_id
      left join projects p on p.id = i.project_id
      order by i.created_at desc limit 200
    `;
    return { invoices: await attachItems(sql, rows), billingProfileConfigured: Boolean(billingProfile()), billingProfile: billingProfile() };
  });

export const listMyInvoices = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<InvoiceQueryRow>`
      select i.id, i.invoice_number, i.title, c.display_name as client_name, c.email as client_email,
             p.title as project_title, i.currency, i.subtotal, i.tax_rate_bps, i.tax_amount,
             i.total, i.status, i.issue_date, i.due_date, i.issued_at, i.paid_at,
             i.payment_reference, i.notes, i.created_at,
             i.seller_legal_name, i.seller_address, i.seller_email, i.seller_phone, i.seller_tax_id
      from project_invoices i
      inner join client_accounts c on c.id = i.client_id
      left join projects p on p.id = i.project_id
      where c.user_id = ${context.userId} and i.status <> 'draft'
      order by i.created_at desc
    `;
    return { invoices: await attachItems(sql, rows), billingProfile: billingProfile() };
  });
