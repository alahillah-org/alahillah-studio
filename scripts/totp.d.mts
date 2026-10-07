/** RFC 6238 TOTP code (SHA-1, 6 digits, 30 s) for a base32 secret. */
/** Milliseconds until the current 30 s window ends. */
export function msLeftInWindow(now?: number): number;
/** Waits for a fresh 30 s window when the current one ends within `margin` ms. */
export function freshWindow(margin?: number): Promise<void>;
export function totp(base32Secret: string, now?: number): string;
