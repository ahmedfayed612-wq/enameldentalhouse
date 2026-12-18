/** Public half of the Web Push (VAPID) key pair. Not a secret: browsers need it
 * to subscribe. The private half is a Supabase Edge Function secret
 * (VAPID_PRIVATE_KEY) and must match this key. */
export const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ||
  "BJCZcfpK7Tbsk2oshRW_MvXwq1XtKF8KUr6_WJdxTzasi3daf9rd0ZQvagX-tM6OGJgBXjul5f8eNj18EAJ_mcI";
