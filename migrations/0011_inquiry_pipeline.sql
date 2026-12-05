-- Complete the prospect qualification pipeline and lightweight follow-up ownership.
alter table inquiries drop constraint if exists inquiries_status_chk;
alter table inquiries
  add constraint inquiries_status_chk
  check (status in ('new', 'in_review', 'contacted', 'proposal_sent', 'won', 'lost', 'replied', 'closed'));

alter table inquiries
  add column if not exists assigned_to text references "user" ("id") on delete set null,
  add column if not exists next_follow_up_at date,
  add column if not exists lost_reason text;

create index if not exists inquiries_assigned_to_idx on inquiries (assigned_to);
create index if not exists inquiries_follow_up_idx on inquiries (next_follow_up_at)
  where next_follow_up_at is not null;
