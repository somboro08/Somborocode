-- Private project documents stored in Supabase Storage; metadata stays in the app database.
create table if not exists project_documents (
  id text primary key,
  project_id text not null references projects(id) on delete cascade,
  uploaded_by text not null references "user"(id) on delete restrict,
  storage_path text not null unique,
  original_name text not null,
  content_type text not null,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 10485760),
  visibility text not null default 'team',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint project_documents_visibility_chk check (visibility in ('team', 'client'))
);
create index if not exists project_documents_project_created_idx
  on project_documents(project_id, created_at desc) where deleted_at is null;
