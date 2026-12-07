-- Preserve the legal issuer details on each issued invoice.
alter table project_invoices
  add column if not exists seller_legal_name text,
  add column if not exists seller_address text,
  add column if not exists seller_email text,
  add column if not exists seller_phone text,
  add column if not exists seller_tax_id text;
