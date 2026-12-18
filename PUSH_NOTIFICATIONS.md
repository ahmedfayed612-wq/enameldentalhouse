# Dashboard push notifications (even when the dashboard is closed)

Every phone or computer that turns on the 🔔 bell in the admin dashboard gets a
system notification when:

- a new appointment is booked (from the website or the dashboard),
- an appointment is cancelled or moved to another time,
- a patient is marked as arrived.

It works with the dashboard tab closed, the browser in the background, and on
phones with the screen locked.

## How it works

1. `supabase/migrations/0007_push_notifications.sql` adds a trigger on
   `appointments` that queues an event and calls the Edge Function (via `pg_net`,
   asynchronously; a booking never waits for or fails because of it).
2. `supabase/functions/appointment-push` sends the event with Web Push to every
   registered device of an **active** staff member.
3. `public/admin-sw.js` (service worker) shows it, and opens the dashboard when tapped.
4. Signing out of the dashboard removes that device; turning the bell off does too.

## Setup status

Done on the live project (2026-12-18): migrations 0006–0008 applied, the
`appointment-push` function deployed without JWT checks, and
`push_config.function_url` set. The function created its own Web Push key
pair on first use and keeps it in `public.push_vapid`, which only the
function can read. No keys are copied by hand or stored in this repo.

To set it up on a new Supabase project:

1. Run migrations `0006`, `0007` and `0008` in the SQL Editor.
2. `supabase functions deploy appointment-push --no-verify-jwt`
3. In the SQL Editor (use your project ref):
   ```sql
   update public.push_config
     set function_url = 'https://<project-ref>.supabase.co/functions/v1/appointment-push'
     where id = 1;
   ```

## Each device

Open the dashboard, sign in, press the bell, allow notifications. On
iPhone/iPad (iOS 16.4+): first Share → **Add to Home Screen**, open the
dashboard from that icon, then press the bell.

## Notes

- Notification text is in Arabic.
- Rotating the keys: `delete from public.push_vapid;` and the function makes a
  new pair on its next call. Devices re-subscribe automatically the next time
  they open the dashboard.
