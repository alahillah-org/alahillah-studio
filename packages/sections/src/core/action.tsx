// Calls to action. A section stores what the button does; the link comes from the company profile
// (phone, WhatsApp, email) or the page list, so a changed number updates every button.
import { MessageCircle, Mail, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { z } from "zod";
import type { SectionContext } from "./context.ts";
import type { Projected } from "./define.ts";
import { telHref, whatsappHref } from "./phone.ts";
import { text } from "./schema.ts";

export const ACTION_KINDS = ["call", "whatsapp", "email", "page"] as const;

export const action = z.strictObject({
  label: text,
  kind: z.enum(ACTION_KINDS),
  /** For kind "page": the page id (its URL differs per language). */
  pageId: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
});

export type ResolvedAction = { href: string; label: ReactNode; icon: ReactNode | null };

const ICON = "size-5 shrink-0";

/** The link for an action, or null when the company has no such contact or page. */
export function resolveAction(
  value: Projected<z.output<typeof action>> | undefined,
  ctx: SectionContext,
): ResolvedAction | null {
  if (!value) return null;
  const { site } = ctx;
  switch (value.kind) {
    case "call":
      return site.phone
        ? {
            href: telHref(site.phone),
            label: value.label,
            icon: <Phone aria-hidden className={ICON} />,
          }
        : null;
    case "whatsapp":
      return site.whatsapp
        ? {
            href: whatsappHref(site.whatsapp),
            label: value.label,
            icon: <MessageCircle aria-hidden className={ICON} />,
          }
        : null;
    case "email":
      return site.email
        ? {
            href: `mailto:${site.email}`,
            label: value.label,
            icon: <Mail aria-hidden className={ICON} />,
          }
        : null;
    case "page": {
      const href = value.pageId ? site.pageHrefs[value.pageId] : undefined;
      return href ? { href, label: value.label, icon: null } : null;
    }
  }
}
