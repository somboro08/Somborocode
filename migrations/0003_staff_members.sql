-- Explicit allow-list for internal Somboro-code staff access.
-- Customers and prospects never receive staff access merely by creating an account.
create table if not exists staff_members (
  user_id text primary key references "user" ("id") on delete cascade,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  constraint staff_members_role_chk check (role in ('owner', 'admin', 'manager', 'member'))
);

create index if not exists staff_members_role_idx on staff_members (role);
