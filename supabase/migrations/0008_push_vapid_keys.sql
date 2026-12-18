-- Enamel Dental House — Web Push key pair stored in the database
--
-- The `appointment-push` Edge Function creates its VAPID key pair on first use
-- and keeps it here, so no private key ever has to be copied by hand. Only the
-- service role (the Edge Function) can read this table: RLS is on with no
-- policies, and table grants are revoked from the API roles as well. The
-- dashboard gets the PUBLIC key from the function (GET).

create table public.push_vapid (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table public.push_vapid enable row level security;
revoke all on table public.push_vapid from anon, authenticated;
