-- In-app notifications. Every row belongs to exactly one authenticated recipient.
create table if not exists user_notifications (
  id text primary key,
  recipient_user_id text not null references "user"(id) on delete cascade,
  actor_user_id text references "user"(id) on delete set null,
  type text not null,
  title text not null,
  body text not null,
  href text,
  entity_type text,
  entity_id text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint user_notifications_type_chk check (
    type in ('project_message', 'quote_sent', 'quote_response', 'project_status', 'document_shared')
  ),
  constraint user_notifications_href_chk check (href is null or href like '/%')
);
create index if not exists user_notifications_recipient_created_idx
  on user_notifications(recipient_user_id, created_at desc);
create index if not exists user_notifications_unread_idx
  on user_notifications(recipient_user_id, created_at desc) where read_at is null;
