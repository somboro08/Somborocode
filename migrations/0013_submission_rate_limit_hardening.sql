-- Keep the public form rate-limit table bounded during sustained use.
create index if not exists submission_rate_limits_window_idx
  on submission_rate_limits (window_started_at);
