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

## One-time setup (Supabase)

The key pair was generated into `.env.push.local` (git-ignored, keep it private).
The public key is also in `src/lib/push-config.ts`, and the two must match.

1. **Run the migrations** in Supabase → SQL Editor, in order:
   `0006_realtime_appointments.sql` (optional, instant in-page updates) and
   `0007_push_notifications.sql`.
2. **Add the function secrets** in Supabase → Edge Functions → Secrets
   (copy the values from `.env.push.local`):
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
3. **Deploy the function without JWT checks** (it only sends events the database queued):
   ```bash
   supabase functions deploy appointment-push --no-verify-jwt
   ```
4. **Point the trigger at the function** (SQL Editor; use your project ref):
   ```sql
   update public.push_config
     set function_url = 'https://<project-ref>.supabase.co/functions/v1/appointment-push'
     where id = 1;
   ```
5. On each device: open the dashboard, sign in, press the bell, allow notifications.
   On iPhone/iPad (iOS 16.4+): first Share → **Add to Home Screen**, open the
   dashboard from that icon, then press the bell.

## Notes

- Notification text is in Arabic.
- Rotating the keys: generate a new pair, update the secrets and
  `src/lib/push-config.ts` together; devices re-subscribe automatically the next
  time they open the dashboard.
- Until step 4 is done, nothing is sent, but the dashboard still shows
  notifications while it is open, as before.
