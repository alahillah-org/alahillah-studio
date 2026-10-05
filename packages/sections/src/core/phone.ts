// Phone links and display (research note 2026-10-05 section patterns §6). Numbers are stored in
// E.164 with optional spaces (`+971 4 123 4567`, engine `phone` schema).

/** Digits only, with the leading +. */
export function e164(phone: string): string {
  return `+${phone.replace(/\D/g, "")}`;
}

export function telHref(phone: string): string {
  return `tel:${e164(phone)}`;
}

/** WhatsApp click-to-chat: the E.164 number as digits only (no plus, no spaces). */
export function whatsappHref(phone: string, message?: string): string {
  const base = `https://wa.me/${phone.replace(/\D/g, "")}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/**
 * Display form. UAE numbers: mobiles `+971 50 123 4567`, landlines `+971 4 123 4567`. Other
 * numbers keep the spacing they were stored with.
 */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const uae = /^971(5\d)(\d{3})(\d{4})$/.exec(digits) ?? /^971([2-79])(\d{3})(\d{4})$/.exec(digits);
  if (uae) return `+971 ${uae[1]} ${uae[2]} ${uae[3]}`;
  return phone.trim().startsWith("+") ? phone.trim() : `+${phone.trim()}`;
}
