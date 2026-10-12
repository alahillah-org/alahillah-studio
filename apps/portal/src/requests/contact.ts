// One-tap replies (plan §16): a wa.me link with a prefilled message, and a tel: link. Phone numbers
// arrive as the visitor typed them (`+971 50 123 4567`, `050-123-4567`, `00971…`); WhatsApp needs
// the full international number as digits only (https://faq.whatsapp.com/5913398998672934).
// The message text comes from the i18n messages, in the language the visitor used on the site.

/** UAE numbers written the local way: a leading 0 then 8 or 9 digits (050 123 4567, 04 123 4567). */
const UAE_LOCAL = /^0([1-9][0-9]{7,8})$/;
/** A UAE mobile without its leading 0 (50 123 4567): 5 then 8 digits. */
const UAE_MOBILE_BARE = /^(5[0-9]{8})$/;

/**
 * The international number as digits (`971501234567`), or null when it can't be one for sure.
 * With `+` or `00` the visitor gave the country code; without it only UAE forms are accepted
 * (every site is a UAE business), so `50 123 4567` is not mistaken for Belize (+501).
 */
export function internationalDigits(phone: string): string | null {
  const compact = phone.trim().replace(/[\s().-]/g, "");
  let digits: string | null;
  if (compact.startsWith("+")) digits = compact.slice(1);
  else if (compact.startsWith("00")) digits = compact.slice(2);
  else if (compact.startsWith("971")) digits = compact;
  else {
    const local = UAE_LOCAL.exec(compact) ?? UAE_MOBILE_BARE.exec(compact);
    digits = local ? `971${local[1] ?? ""}` : null;
  }
  // E.164: at most 15 digits, no leading 0 once the country code is in front.
  return digits !== null && /^[1-9][0-9]{7,14}$/.test(digits) ? digits : null;
}

/** `https://wa.me/971501234567?text=…`, or null without a usable number. */
export function whatsappUrl(phone: string, message: string): string | null {
  const digits = internationalDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * `tel:+971501234567`. A number we can't place gets a call link as typed (digits only, no `+`
 * added), so the phone dials what the visitor wrote; null when there are no digits to dial.
 */
export function telUrl(phone: string): string | null {
  const digits = internationalDigits(phone);
  if (digits) return `tel:+${digits}`;
  const typed = phone.replace(/[^0-9]/g, "");
  return typed.length >= 3 && typed.length <= 15 ? `tel:${typed}` : null;
}

/** `mailto:` for a plain address only: `?`, `&`, `%` or `#` could prefill a subject or a bcc. */
export function mailtoUrl(email: string): string | null {
  return /^[^\s?&%#]+@[^\s?&%#]+$/.test(email) ? `mailto:${email}` : null;
}

/** U+2066 (LRI) … U+2069 (PDI): keeps a Latin reference such as QT-0042 intact in Arabic text. */
export function isolateLtr(text: string): string {
  return `\u2066${text}\u2069`;
}
