-- Charity contribution cycle hardening
-- Applies contribution percent changes from next billing cycle only.

alter table public.user_charity_preferences
  add column if not exists pending_contribution_percent numeric(5,2);

alter table public.user_charity_preferences
  drop constraint if exists user_charity_preferences_pending_contribution_percent_check;

alter table public.user_charity_preferences
  add constraint user_charity_preferences_pending_contribution_percent_check
  check (
    pending_contribution_percent is null
    or (pending_contribution_percent >= 10.00 and pending_contribution_percent <= 100.00)
  );
