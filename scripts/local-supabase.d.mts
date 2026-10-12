/** The local stack's URL and keys (local only; refuses any URL but 127.0.0.1). */
export function localStack(): {
  url: string;
  publishableKey: string;
  secretKey: string;
  /** Mailpit's API origin (the stack's caught emails), or null if it isn't running. */
  mailpitUrl: string | null;
};
/** The public part only: what the studio and the browser may see. */
export function publicEnv(): {
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: string;
};
