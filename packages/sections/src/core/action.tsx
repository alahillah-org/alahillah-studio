// Calls to action. A section stores what the button does; the link comes from the company profile
// (phone, WhatsApp, email) or the page list, so a changed number updates every button. Kind "link"
// opens another website (P1-17) in a new tab, announced to screen readers.
import { isSafeLinkUrl } from "@alahillah/engine";
import { MessageCircle, Mail, Phone } from "lucide-react";
import type { ReactNode } from "react";
import type { z } from "zod";
import type { SectionContext } from "./context.ts";
import type { Projected } from "./define.ts";
import { telHref, whatsappHref } from "./phone.ts";
import type { action } from "./schema.ts";

// The schema lives in schema.ts (no JSX), so Node scripts can load section schemas.
export { action, ACTION_KINDS } from "./schema.ts";

export type ResolvedAction = {
  href: string;
  label: ReactNode;
  icon: ReactNode | null;
  /** Another website: the screen-reader note that it opens in a new tab (ActionLink `external`). */
  external?: string;
};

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
    case "link":
      // The schema already refused unsafe addresses; the canvas renders unvalidated edits.
      return isSafeLinkUrl(value.url)
        ? { href: value.url, label: value.label, icon: null, external: ctx.labels.opensExternal }
        : null;
  }
}
