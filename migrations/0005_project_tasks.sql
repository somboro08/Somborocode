-- Project tasks and milestones shared with customers when explicitly marked visible.
create table if not exists project_tasks (
  id text primary key,
  project_id text not null references projects(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'todo',
  due_date date,
  visible_to_client boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_tasks_status_chk check (status in ('todo', 'in_progress', 'done', 'blocked'))
);

create index if not exists project_tasks_project_position_idx
  on project_tasks (project_id, position, created_at);
