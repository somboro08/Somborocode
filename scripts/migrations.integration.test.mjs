import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrationDirectory = new URL("../migrations/", import.meta.url);
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.+\.sql$/.test(name))
  .sort();

test("all ordered application migrations apply cleanly to PostgreSQL", async () => {
  const db = new PGlite();
  try {
    for (const name of migrationFiles) {
      await db.exec(readFileSync(new URL(name, migrationDirectory), "utf8"));
    }

    await db.exec(`
      insert into "user" ("id", "name", "email", "emailVerified")
      values ('staff-1', 'Staff Member', 'staff@example.test', true);
      insert into staff_members (user_id, role) values ('staff-1', 'owner');
      insert into client_accounts (id, user_id, display_name, email)
      values ('client-1', null, 'Client Test', 'client@example.test');
      insert into inquiries (id, reference, kind, status, name, email, description)
      values ('inquiry-1', 'SC-TEST-1', 'project', 'proposal_sent', 'Test', 'test@example.test', 'Description longue pour valider le schéma');
      insert into projects (id, reference, client_id, title, summary)
      values ('project-1', 'SC-PROJ-TEST', 'client-1', 'Projet test', 'Résumé de test suffisamment long');
      insert into project_quotes (id, reference, client_id, project_id, title, subtotal, status, created_by)
      values ('quote-1', 'SC-DEV-TEST', 'client-1', 'project-1', 'Devis test', 10000, 'accepted', 'staff-1');
      insert into project_quote_items (id, quote_id, description, quantity, unit_price, line_total)
      values ('quote-item-1', 'quote-1', 'Prestation test', 1, 10000, 10000);
      insert into project_invoices
        (id, invoice_number, source_quote_id, client_id, project_id, title, subtotal, tax_rate_bps, tax_amount, total, due_date, created_by)
      values
        ('invoice-1', 'SC-FAC-TEST', 'quote-1', 'client-1', 'project-1', 'Facture test', 10000, 0, 0, 10000, current_date + 14, 'staff-1');
      insert into project_invoice_items (id, invoice_id, description, quantity, unit_price, line_total)
      values ('invoice-item-1', 'invoice-1', 'Prestation test', 1, 10000, 10000);
      insert into user_notifications (id, recipient_user_id, type, title, body)
      values ('notification-1', 'staff-1', 'invoice_issued', 'Facture disponible', 'Une facture est disponible.');
    `);

    const invoiceRows = await db.query(
      "select invoice_number, total::int as total, status from project_invoices where id = $1",
      ["invoice-1"],
    );
    assert.deepEqual(invoiceRows.rows, [{
      invoice_number: "SC-FAC-TEST",
      total: 10000,
      status: "draft",
    }]);

    await assert.rejects(
      db.exec(`insert into project_invoices
        (id, invoice_number, source_quote_id, client_id, title, subtotal, tax_rate_bps, tax_amount, total, created_by)
        values ('invoice-2', 'SC-FAC-TEST-2', 'quote-1', 'client-1', 'Doublon', 1, 0, 0, 1, 'staff-1')`),
      /unique|duplicate/i,
    );
  } finally {
    await db.close();
  }
});
