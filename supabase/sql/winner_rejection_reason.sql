-- Winner verification enhancement
-- Adds rejection reason to support transparent admin verification decisions.

alter table public.winners
  add column if not exists rejection_reason text;
