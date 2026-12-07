-- Project conversations shared between a customer and the assigned team.
create table if not exists project_messages (
  id text primary key,
  project_id text not null references projects(id) on delete cascade,
  author_user_id text not null references "user"("id") on delete restrict,
  sender_role text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint project_messages_sender_role_chk check (sender_role in ('client', 'staff')),
  constraint project_messages_body_chk check (length(trim(body)) between 1 and 4000)
);

create index if not exists project_messages_project_created_idx
  on project_messages (project_id, created_at asc);
