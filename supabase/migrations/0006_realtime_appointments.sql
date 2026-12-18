-- Enamel Dental House — instant dashboard notifications
-- Adds public.appointments to Supabase Realtime so every signed-in dashboard
-- device hears about new bookings / changes immediately. Without this the
-- dashboard still checks every 20 seconds, so applying it is optional.
-- RLS still applies: Realtime only delivers rows the signed-in staff member
-- is allowed to read (appointments_staff policy).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appointments'
     ) then
    alter publication supabase_realtime add table public.appointments;
  end if;
end;
$$;
