-- Customer identity mapping and customer-visible project tracking.
-- A customer account is linked to a verified Better Auth user by staff only.
create table if not exists client_accounts (
  id text primary key,
  user_id text unique references "user" ("id") on delete set null,
  display_name text not null,
  email text not null,
  organization text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists client_accounts_email_uidx on client_accounts (lower(email));

create table if not exists projects (
  id text primary key,
  reference text not null unique,
  client_id text not null references client_accounts(id) on delete restrict,
  title text not null,
  summary text not null,
  status text not null default 'planning',
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_status_chk check (
    status in ('planning', 'in_progress', 'waiting_client', 'review', 'completed', 'cancelled')
  )
);

create index if not exists projects_client_created_idx on projects (client_id, created_at desc);
create index if not exists projects_status_idx on projects (status);

create table if not exists project_updates (
  id text primary key,
  project_id text not null references projects(id) on delete cascade,
  author_user_id text not null references "user"("id") on delete restrict,
  title text not null,
  body text not null,
  visibility text not null default 'client',
  created_at timestamptz not null default now(),
  constraint project_updates_visibility_chk check (visibility in ('client', 'internal'))
);

create index if not exists project_updates_project_created_idx on project_updates (project_id, created_at desc);
