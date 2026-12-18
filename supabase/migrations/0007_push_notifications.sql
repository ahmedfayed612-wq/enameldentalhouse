-- Enamel Dental House — push notifications to closed dashboards
--
-- Every device that turns on notifications from the dashboard bell registers a
-- Web Push subscription here. When an appointment is booked (website or
-- dashboard), cancelled, rescheduled or a patient arrives, a trigger queues an
-- event and asks the `appointment-push` Edge Function to deliver it to every
-- registered device of an active staff member — even if the dashboard is
-- closed.
--
-- Safe to apply before the Edge Function exists: until push_config.function_url
-- is set the trigger only queues events, and nothing here can ever make a
-- booking fail.

create extension if not exists pg_net;

-- ============ DEVICE SUBSCRIPTIONS ============
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Staff can see and remove their own devices. Writes go through the RPCs below.
create policy push_subscriptions_own_read on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy push_subscriptions_own_delete on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- Register (or move to the signed-in user) this browser's subscription.
create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 2000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'invalid subscription' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent;
end;
$$;

-- Remove this browser's subscription (on sign-out or when turned off).
-- Knowing the endpoint is proof of being that device.
create or replace function public.unregister_push_subscription(p_endpoint text)
returns void
language sql security definer set search_path = public
as $$ delete from public.push_subscriptions where endpoint = p_endpoint $$;

revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
revoke all on function public.unregister_push_subscription(text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.unregister_push_subscription(text) to authenticated;

-- ============ CONFIG (function URL; not a secret) ============
create table public.push_config (
  id smallint primary key default 1 check (id = 1),
  function_url text
);
insert into public.push_config (id) values (1) on conflict do nothing;
alter table public.push_config enable row level security;
-- No policies: only the owner of the trigger function / service role reads it.

-- ============ EVENT QUEUE ============
create table public.appointment_push_events (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  kind text not null check (kind in ('new', 'cancelled', 'arrived', 'rescheduled')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index appointment_push_events_unsent_idx
  on public.appointment_push_events (created_at) where sent_at is null;
alter table public.appointment_push_events enable row level security;
-- No policies: only the Edge Function (service role) reads/updates events.

create or replace function public.queue_appointment_push()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_kind text;
  v_event bigint;
  v_url text;
begin
  v_kind := case
    when tg_op = 'INSERT' then 'new'
    when new.status = 'cancelled' and old.status is distinct from 'cancelled' then 'cancelled'
    when new.status = 'arrived' and old.status is distinct from 'arrived' then 'arrived'
    when new.starts_at is distinct from old.starts_at then 'rescheduled'
    else null
  end;
  if v_kind is null then
    return new;
  end if;

  begin
    insert into public.appointment_push_events (appointment_id, kind)
    values (new.id, v_kind)
    returning id into v_event;

    select function_url into v_url from public.push_config where id = 1;
    if v_url is not null and v_url <> '' then
      -- pg_net is asynchronous: the booking does not wait for delivery.
      perform net.http_post(
        url := v_url,
        body := jsonb_build_object('event_id', v_event),
        headers := jsonb_build_object('Content-Type', 'application/json')
      );
    end if;
  exception when others then
    -- Notifications are best-effort; never block or fail the booking.
    null;
  end;
  return new;
end;
$$;

create trigger appointments_queue_push
  after insert or update on public.appointments
  for each row execute function public.queue_appointment_push();
