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

      insert into "user" ("id", "name", "email", "emailVerified")
      values ('client-user', 'Client Test', 'client-user@example.test', true);
      update client_accounts set user_id = 'client-user' where id = 'client-1';
      insert into project_quotes (id, reference, client_id, title, subtotal, status, created_by)
      values ('quote-2', 'SC-DEV-TEST-2', 'client-1', 'Prestation sans projet', 5000, 'accepted', 'staff-1');
      insert into project_invoices
        (id, invoice_number, source_quote_id, client_id, title, subtotal, tax_rate_bps, tax_amount, total, due_date, created_by, status)
      values
        ('invoice-2', 'SC-FAC-TEST-2', 'quote-2', 'client-1', 'Prestation sans projet', 5000, 0, 0, 5000, current_date + 14, 'staff-1', 'issued');
      update project_invoices
      set status = 'issued',
          seller_legal_name = 'Somboro Code SARL',
          seller_address = 'Abomey-Calavi, Bénin',
          seller_email = 'facturation@example.test'
      where id = 'invoice-1';
    `);

    const invoiceRows = await db.query(
      "select invoice_number, total::int as total, status from project_invoices where id = $1",
      ["invoice-1"],
    );
    assert.deepEqual(invoiceRows.rows, [{
      invoice_number: "SC-FAC-TEST",
      total: 10000,
      status: "issued",
    }]);

    const issuerSnapshot = await db.query(
      "select seller_legal_name, seller_address, seller_email from project_invoices where id = $1",
      ["invoice-1"],
    );
    assert.deepEqual(issuerSnapshot.rows, [{
      seller_legal_name: "Somboro Code SARL",
      seller_address: "Abomey-Calavi, Bénin",
      seller_email: "facturation@example.test",
    }]);

    // Client invoices without a linked project must remain visible in the portal.
    const visibleInvoices = await db.query(
      `select i.invoice_number, p.title as project_title
       from project_invoices i
       inner join client_accounts c on c.id = i.client_id
       left join projects p on p.id = i.project_id
       where c.user_id = $1 and i.status <> 'draft'
       order by i.invoice_number`,
      ["client-user"],
    );
    assert.deepEqual(visibleInvoices.rows, [
      { invoice_number: "SC-FAC-TEST", project_title: "Projet test" },
      { invoice_number: "SC-FAC-TEST-2", project_title: null },
    ]);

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


test("client invitations bind once to a verified matching email and cannot be replayed", async () => {
  const db = new PGlite();
  try {
    for (const name of migrationFiles) {
      await db.exec(readFileSync(new URL(name, migrationDirectory), "utf8"));
    }
    await db.exec(`
      insert into "user" ("id", "name", "email", "emailVerified")
      values ('invite-user', 'Invited Client', 'invite@example.test', true);
      insert into "user" ("id", "name", "email", "emailVerified")
      values ('wrong-user', 'Wrong Client', 'wrong@example.test', true);
      insert into client_accounts (id, display_name, email)
      values ('invite-client', 'Invited Client', 'invite@example.test');
      insert into client_invitations
        (id, client_id, invited_email, token_hash, created_by, expires_at)
      values
        ('invite-1', 'invite-client', 'invite@example.test', '${"a".repeat(64)}', 'invite-user', now() + interval '7 days');
    `);

    const acceptSql = `
      with candidate as (
        select i.id as invitation_id, i.client_id
        from client_invitations i
        inner join client_accounts c on c.id = i.client_id
        inner join "user" u on u.id = $2
          and lower(u.email) = lower(i.invited_email)
          and u."emailVerified" = true
        where i.token_hash = $1
          and i.status = 'pending'
          and i.expires_at > now()
          and (c.user_id is null or c.user_id = $2)
        for update of i, c
      ),
      linked as (
        update client_accounts c
        set user_id = $2, updated_at = now()
        from candidate x
        where c.id = x.client_id and (c.user_id is null or c.user_id = $2)
        returning c.id as client_id, x.invitation_id
      ),
      accepted as (
        update client_invitations i
        set status = 'accepted', accepted_at = now(), delivery_error = null
        from linked l
        where i.id = l.invitation_id and i.status = 'pending'
        returning l.client_id
      )
      select client_id from accepted limit 1
    `;
    const first = await db.query(acceptSql, ["a".repeat(64), "invite-user"]);
    assert.deepEqual(first.rows, [{ client_id: "invite-client" }]);

    const linked = await db.query("select user_id from client_accounts where id = $1", ["invite-client"]);
    assert.deepEqual(linked.rows, [{ user_id: "invite-user" }]);

    const replay = await db.query(acceptSql, ["a".repeat(64), "invite-user"]);
    assert.deepEqual(replay.rows, []);

    await db.exec(`
      insert into client_accounts (id, display_name, email)
      values ('wrong-client', 'Wrong Client', 'wrong-client@example.test');
      insert into client_invitations
        (id, client_id, invited_email, token_hash, created_by, expires_at)
      values
        ('invite-2', 'wrong-client', 'wrong-client@example.test', '${"b".repeat(64)}', 'invite-user', now() + interval '7 days');
    `);
    const mismatch = await db.query(acceptSql, ["b".repeat(64), "wrong-user"]);
    assert.deepEqual(mismatch.rows, []);
    const untouched = await db.query("select user_id from client_accounts where id = $1", ["wrong-client"]);
    assert.deepEqual(untouched.rows, [{ user_id: null }]);

    await db.exec(`
      insert into client_accounts (id, display_name, email)
      values ('expired-client', 'Expired Client', 'expired@example.test');
      insert into client_invitations
        (id, client_id, invited_email, token_hash, created_by, expires_at)
      values
        ('invite-3', 'expired-client', 'expired@example.test', '${"c".repeat(64)}', 'invite-user', now() - interval '1 minute');
    `);
    const expired = await db.query(acceptSql, ["c".repeat(64), "invite-user"]);
    assert.deepEqual(expired.rows, []);
  } finally {
    await db.close();
  }
});
