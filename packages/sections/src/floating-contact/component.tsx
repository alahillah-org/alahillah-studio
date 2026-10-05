// The site-level floating WhatsApp / call button (plan §15.3: a site setting, not a page section).
// Fixed at the bottom inline-end corner, clear of the iPhone home bar (safe-area inset), at least
// 44px. The site layout renders it when the setting is on (P1-10) and adds bottom padding to the
// footer so it never covers content.
import { MessageCircle, Phone } from "lucide-react";
import type { SectionContext } from "../core/context.ts";
import { telHref, whatsappHref } from "../core/phone.ts";
import { cx } from "../core/ui.tsx";

export type FloatingContactMode = "whatsapp" | "call" | "both";

export function FloatingContact({ ctx, mode }: { ctx: SectionContext; mode: FloatingContactMode }) {
  const { site, labels } = ctx;
  const whatsapp = mode !== "call" && site.whatsapp ? whatsappHref(site.whatsapp) : null;
  const call = mode !== "whatsapp" && site.phone ? telHref(site.phone) : null;
  if (!whatsapp && !call) return null;
  const button =
    "inline-flex size-14 items-center justify-center rounded-full shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)";
  return (
    <div
      data-floating-contact
      className="inset-e-4 fixed bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-3"
    >
      {call ? (
        <a
          href={call}
          aria-label={labels.callUs}
          className={cx(button, "bg-white text-(--color-primary)")}
        >
          <Phone aria-hidden className="size-6" />
        </a>
      ) : null}
      {whatsapp ? (
        <a
          href={whatsapp}
          aria-label={labels.chatOnWhatsApp}
          className={cx(button, "bg-(--color-primary) text-(--color-on-primary)")}
        >
          <MessageCircle aria-hidden className="size-7" />
        </a>
      ) : null}
    </div>
  );
}
