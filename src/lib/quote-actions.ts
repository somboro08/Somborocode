import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { z } from "zod";

const itemSchema = z.object({
  description: z.string().trim().min(2).max(240),
  quantity: z.number().positive().max(100000).refine((value) => Number.isInteger(value * 100), "La quantité accepte au maximum deux décimales."),
  unitPrice: z.number().int().nonnegative().max(100000000000),
});
const createSchema = z.object({
  clientId: z.string().min(1).max(64),
  projectId: z.string().max(64).optional(),
  title: z.string().trim().min(3).max(180),
  introduction: z.string().trim().max(2000).optional(),
  validUntil: z.iso.date().optional(),
  items: z.array(itemSchema).min(1).max(40),
});
const responseSchema = z.object({
  quoteId: z.string().min(1).max(64),
  decision: z.enum(["accepted", "rejected"]),
  note: z.string().trim().max(1000).optional(),
});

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
function id() { return globalThis.crypto.randomUUID(); }
function reference() {
  const date = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  return `SC-DEV-${date}-${globalThis.crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

/** Create a draft quote. All amounts are integer XOF; totals are computed server-side. */
export const createQuote = createServerFn({ method: "POST" })
  .middleware([authMiddleware]).validator(createSchema)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const clients = await sql<{ id: string }>`select id from client_accounts where id = ${data.clientId} limit 1`;
    if (!clients[0]) throw new Error("Client introuvable.");
    if (data.projectId) {
      const projects = await sql<{ id: string }>`select id from projects where id = ${data.projectId} and client_id = ${data.clientId} limit 1`;
      if (!projects[0]) throw new Error("Le projet sélectionné n'appartient pas à ce client.");
    }
    const normalized = data.items.map((item) => ({
      ...item,
      lineTotal: Math.round(item.quantity * item.unitPrice),
    }));
    const subtotal = normalized.reduce((sum, item) => sum + item.lineTotal, 0);
    if (!Number.isSafeInteger(subtotal)) throw new Error("Le montant total dépasse la limite autorisée.");
    if (data.validUntil && data.validUntil < new Date().toISOString().slice(0, 10)) {
      throw new Error("La date de validité ne peut pas être dans le passé.");
    }
    const quoteId = id();
    const quoteReference = reference();
    const itemPayload = normalized.map((item, position) => ({
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      line_total: item.lineTotal,
      position,
      id: id(),
    }));
    // One SQL statement makes the quote and all its lines atomic, even without a pool transaction.
    await sql`
      with created_quote as (
        insert into project_quotes
          (id, reference, client_id, project_id, title, introduction, subtotal, valid_until, created_by)
        values
          (${quoteId}, ${quoteReference}, ${data.clientId}, ${data.projectId ?? null},
           ${data.title}, ${data.introduction ?? null}, ${subtotal}, ${data.validUntil ?? null}, ${context.userId})
        returning id
      )
      insert into project_quote_items (id, quote_id, description, quantity, unit_price, line_total, position)
      select item.id, created_quote.id, item.description, item.quantity, item.unit_price, item.line_total, item.position
      from created_quote
      cross join jsonb_to_recordset(${JSON.stringify(itemPayload)}::jsonb)
        as item(id text, description text, quantity numeric, unit_price bigint, line_total bigint, position integer)
    `;
    return { id: quoteId, reference: quoteReference, subtotal };
  });

export const sendQuote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ quoteId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const rows = await sql<{ id: string; client_id: string; title: string; reference: string }>`
      update project_quotes set status = 'sent', sent_at = now(), updated_at = now()
      where id = ${data.quoteId} and status = 'draft'
        and (valid_until is null or valid_until >= current_date)
        and exists (select 1 from client_accounts c where c.id = project_quotes.client_id and c.user_id is not null)
      returning id, client_id, title, reference
    `;
    if (!rows[0]) throw new Error("Devis introuvable, déjà transmis ou compte client non associé.");
    const recipients = await sql<{ user_id: string | null }>`
      select user_id from client_accounts where id = ${rows[0].client_id} limit 1
    `;
    const notifications = await import("@/lib/notification-actions");
    await notifications.notifyUser({
      recipientUserId: recipients[0]?.user_id, actorUserId: context.userId,
      type: "quote_sent", title: "Nouveau devis disponible",
      body: `Le devis ${rows[0].reference} — ${rows[0].title} est disponible dans votre espace client.`,
      href: "/espace-client", entityType: "quote", entityId: rows[0].id,
    });
    return { ok: true as const };
  });

export const listMyQuotes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await sql`update project_quotes q set status = 'expired', updated_at = now() from client_accounts c where q.client_id = c.id and c.user_id = ${context.userId} and q.status = 'sent' and q.valid_until < current_date`;
    const rows = await sql<{
      id: string; reference: string; title: string; introduction: string | null;
      subtotal: number; status: "sent" | "accepted" | "rejected" | "expired";
      valid_until: string | null; sent_at: string | null; responded_at: string | null;
      response_note: string | null; project_title: string | null;
    }>`
      select q.id, q.reference, q.title, q.introduction, q.subtotal, q.status,
             q.valid_until, q.sent_at, q.responded_at, q.response_note, p.title as project_title
      from project_quotes q
      inner join client_accounts c on c.id = q.client_id
      left join projects p on p.id = q.project_id
      where c.user_id = ${context.userId} and q.status <> 'draft'
      order by q.created_at desc
    `;
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    const items = await sql<{ id: string; quote_id: string; description: string; quantity: number; unit_price: number; line_total: number }>`
      select id, quote_id, description, quantity, unit_price, line_total
      from project_quote_items where quote_id = any(${ids}::text[]) order by position
    `;
    return rows.map((row) => ({ ...row, items: items.filter((item) => item.quote_id === row.id) }));
  });

/** A customer can decide only on a quote belonging to their authenticated account. */
export const respondToQuote = createServerFn({ method: "POST" })
  .middleware([authMiddleware]).validator(responseSchema)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const rows = await sql<{ id: string; created_by: string; title: string; reference: string }>`
      update project_quotes q
      set status = ${data.decision}, responded_at = now(), response_note = ${data.note ?? null}, updated_at = now()
      from client_accounts c
      where q.id = ${data.quoteId} and q.client_id = c.id
        and c.user_id = ${context.userId} and q.status = 'sent'
        and (q.valid_until is null or q.valid_until >= current_date)
      returning q.id, q.created_by, q.title, q.reference
    `;
    if (!rows[0]) throw new Error("Ce devis n'est plus disponible pour une réponse.");
    const notifications = await import("@/lib/notification-actions");
    await notifications.notifyUser({
      recipientUserId: rows[0].created_by, actorUserId: context.userId,
      type: "quote_response",
      title: data.decision === "accepted" ? "Devis accepté" : "Devis refusé",
      body: `Le client a ${data.decision === "accepted" ? "accepté" : "refusé"} le devis ${rows[0].reference} — ${rows[0].title}.`,
      href: "/equipe/devis", entityType: "quote", entityId: rows[0].id,
    });
    return { ok: true as const };
  });

/** Team can review quotes and their line items, including response notes. */
export const listTeamQuotes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await staffSql(context.userId);
    await sql`update project_quotes set status = 'expired', updated_at = now() where status = 'sent' and valid_until < current_date`;
    const rows = await sql<{
      id: string; reference: string; title: string; client_name: string;
      subtotal: number; status: "draft" | "sent" | "accepted" | "rejected" | "expired";
      created_at: string; valid_until: string | null; introduction: string | null;
      response_note: string | null; responded_at: string | null; project_title: string | null;
      sent_at: string | null;
    }>`
      select q.id, q.reference, q.title, c.display_name as client_name,
             q.subtotal, q.status, q.created_at, q.valid_until, q.introduction,
             q.response_note, q.responded_at, q.sent_at, p.title as project_title
      from project_quotes q
      inner join client_accounts c on c.id = q.client_id
      left join projects p on p.id = q.project_id
      order by q.created_at desc
      limit 200
    `;
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    const items = await sql<{
      id: string; quote_id: string; description: string;
      quantity: number; unit_price: number; line_total: number;
    }>`
      select id, quote_id, description, quantity, unit_price, line_total
      from project_quote_items where quote_id = any(${ids}::text[]) order by position
    `;
    return rows.map((row) => ({
      ...row,
      items: items.filter((item) => item.quote_id === row.id),
    }));
  });
