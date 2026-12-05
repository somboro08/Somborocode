-- Durable email delivery queue for in-app notifications.
create table if not exists notification_email_outbox (
  id text primary key,
  notification_id text not null unique references user_notifications(id) on delete cascade,
  recipient_email text not null,
  subject text not null,
  body text not null,
  href text,
  status text not null default 'pending',
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint notification_email_status_chk check (status in ('pending', 'processing', 'sent', 'dead')),
  constraint notification_email_attempts_chk check (attempts >= 0)
);
create index if not exists notification_email_outbox_pending_idx
  on notification_email_outbox(next_attempt_at, created_at)
  where status in ('pending', 'processing');
