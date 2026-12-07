-- Commercial proposals shared with the customer portal.
create table if not exists project_quotes (
  id text primary key,
  reference text not null unique,
  client_id text not null references client_accounts(id) on delete restrict,
  project_id text references projects(id) on delete set null,
  title text not null,
  introduction text,
  currency char(3) not null default 'XOF',
  subtotal bigint not null default 0,
  status text not null default 'draft',
  valid_until date,
  sent_at timestamptz,
  responded_at timestamptz,
  response_note text,
  created_by text not null references "user"("id") on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_quotes_status_chk check (status in ('draft','sent','accepted','rejected','expired')),
  constraint project_quotes_subtotal_chk check (subtotal >= 0)
);
create table if not exists project_quote_items (
  id text primary key,
  quote_id text not null references project_quotes(id) on delete cascade,
  description text not null,
  quantity numeric(12,2) not null check (quantity > 0),
  unit_price bigint not null check (unit_price >= 0),
  line_total bigint not null check (line_total >= 0),
  position integer not null default 0
);
create index if not exists project_quotes_client_created_idx on project_quotes(client_id, created_at desc);
create index if not exists project_quote_items_quote_position_idx on project_quote_items(quote_id, position);
