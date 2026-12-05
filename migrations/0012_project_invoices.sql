-- Invoices are created from accepted quotes. Payment confirmation is reserved for a verified provider webhook.
alter table user_notifications drop constraint if exists user_notifications_type_chk;
alter table user_notifications
  add constraint user_notifications_type_chk
  check (type in ('project_message', 'quote_sent', 'quote_response', 'project_status', 'document_shared', 'invoice_issued'));

create table if not exists project_invoices (
  id text primary key,
  invoice_number text not null unique,
  source_quote_id text unique references project_quotes(id) on delete restrict,
  client_id text not null references client_accounts(id) on delete restrict,
  project_id text references projects(id) on delete set null,
  title text not null,
  currency char(3) not null default 'XOF',
  subtotal bigint not null,
  tax_rate_bps integer not null default 0,
  tax_amount bigint not null default 0,
  total bigint not null,
  status text not null default 'draft',
  issue_date date,
  due_date date,
  issued_at timestamptz,
  paid_at timestamptz,
  payment_reference text,
  payment_provider text,
  notes text,
  created_by text not null references "user"("id") on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_invoices_status_chk check (status in ('draft', 'issued', 'paid', 'void')),
  constraint project_invoices_amounts_chk check (
    subtotal >= 0 and tax_rate_bps between 0 and 10000 and tax_amount >= 0 and total = subtotal + tax_amount
  )
);

create table if not exists project_invoice_items (
  id text primary key,
  invoice_id text not null references project_invoices(id) on delete cascade,
  description text not null,
  quantity numeric(12,2) not null check (quantity > 0),
  unit_price bigint not null check (unit_price >= 0),
  line_total bigint not null check (line_total >= 0),
  position integer not null default 0
);

create index if not exists project_invoices_client_created_idx
  on project_invoices(client_id, created_at desc);
create index if not exists project_invoices_status_due_idx
  on project_invoices(status, due_date);
create index if not exists project_invoice_items_invoice_position_idx
  on project_invoice_items(invoice_id, position);
