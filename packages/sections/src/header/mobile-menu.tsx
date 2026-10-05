"use client";

// The header's small-screen menu: a disclosure (APG disclosure navigation), not a modal, so no
// focus trap. Escape closes it and returns focus to the button. It renders collapsed from the
// start (no layout shift); visitors without JavaScript get the links from the header's <noscript>.
import { Menu, X } from "lucide-react";
import { useCallback, useId, useRef, useState, type KeyboardEvent } from "react";
import type { NavItem } from "../core/context.ts";
import { cx } from "../core/ui.tsx";

export function MobileMenu({
  nav,
  label,
  openLabel,
  closeLabel,
  editing,
}: {
  nav: NavItem[];
  label: string;
  openLabel: string;
  closeLabel: string;
  editing?: boolean | undefined;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      close();
    }
  };

  return (
    // A real <nav> box (display: contents dropped the landmark in WebKit), hidden on wide screens.
    <nav aria-label={label} className="md:hidden" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-11 items-center justify-center rounded-(--radius) text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-(--color-primary)"
      >
        {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
        <span className="sr-only">{open ? closeLabel : openLabel}</span>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-full z-30 border-y border-slate-200 bg-white px-4 shadow-md"
      >
        <NavLinks nav={nav} editing={editing} />
      </div>
    </nav>
  );
}

/** The menu links (also rendered by the header's <noscript> fallback). */
export function NavLinks({ nav, editing }: { nav: NavItem[]; editing?: boolean | undefined }) {
  return (
    <ul className="flex flex-col gap-1 py-2">
      {nav.map((item) => (
        <li key={item.href}>
          <a
            href={item.href}
            aria-current={item.current ? "page" : undefined}
            onClick={editing ? (event) => event.preventDefault() : undefined}
            className={cx(
              "block rounded-(--radius) px-3 py-3 text-base font-medium hover:bg-slate-100",
              item.current && "text-(--color-primary)",
            )}
          >
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
