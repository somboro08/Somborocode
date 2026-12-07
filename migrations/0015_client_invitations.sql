-- Client access invitations are single-use, expiring and bound to a verified email.
create table if not exists client_invitations (
  id text primary key,
  client_id text not null references client_accounts(id) on delete cascade,
  invited_email text not null,
  token_hash text not null unique,
  status text not null default 'pending',
  created_by text not null references "user"("id") on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  delivery_error text,
  constraint client_invitations_status_chk check (status in ('pending', 'accepted', 'revoked', 'expired'))
);
create unique index if not exists client_invitations_one_pending_per_client_uidx
  on client_invitations(client_id) where status = 'pending';
create index if not exists client_invitations_email_status_idx
  on client_invitations(lower(invited_email), status);
