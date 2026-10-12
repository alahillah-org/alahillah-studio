import type { z } from "zod";
import { resolveAction } from "../core/action.tsx";
import { Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Photo } from "../core/image.tsx";
import { formatPhone, telHref, whatsappHref } from "../core/phone.ts";
import { ActionLink, Container, cx } from "../core/ui.tsx";
import { MobileMenu, NavLinks } from "./mobile-menu.tsx";
import type { headerSchema } from "./schema.ts";

type HeaderProps = Projected<z.output<typeof headerSchema>>;

export function Header({ props, ctx }: SectionArgs<HeaderProps>) {
  const { site, labels, editing } = ctx;
  const action = resolveAction(props.action, ctx);
  const centered = props.variant === "centered";
  const preventInEditor = editing
    ? (event: { preventDefault(): void }) => event.preventDefault()
    : undefined;

  const brand = (
    <a
      href={site.homeHref}
      onClick={preventInEditor}
      className="font-heading flex min-h-11 items-center gap-3 text-xl font-bold text-slate-900"
    >
      {props.logo ? (
        <span className="block h-10 shrink-0">
          <Photo photo={{ ...props.logo, alt: site.name }} ctx={ctx} priority fit="contain" />
        </span>
      ) : (
        <bdi>{site.name}</bdi>
      )}
    </a>
  );

  const desktopNav = (
    <nav aria-label={labels.mainNavigation} className="hidden md:block">
      <ul className={cx("flex flex-wrap items-center gap-1", centered && "justify-center")}>
        {site.nav.map((item) => (
          <li key={item.href}>
            <a
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              onClick={preventInEditor}
              className={cx(
                "inline-flex min-h-11 items-center rounded-(--radius) px-3 font-medium hover:bg-slate-100",
                item.current ? "text-(--color-primary)" : "text-slate-700",
              )}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );

  const button = action ? (
    <ActionLink
      href={action.href}
      icon={action.icon}
      editing={editing}
      external={action.external}
      // max-sm:hidden, not hidden + sm:inline-flex: ActionLink's own inline-flex comes later in
      // the CSS and would win, so the button never hid on phones (P1-10 review).
      className="max-sm:hidden"
    >
      <Text value={action.label} />
    </ActionLink>
  ) : null;

  // The same page in the other language. A full page load (lang and dir change). The label is in
  // its own language. "العربية" on an English page is set in the system font: one word must not
  // download the Arabic web font (about 121 KB) on every English page (P1-10 Lighthouse note,
  // section B). "English" on an Arabic page uses the pair's Latin glyphs, which load anyway.
  const languages =
    site.languages && site.languages.length > 0
      ? site.languages.map((language) => (
          <a
            key={language.locale}
            href={language.href}
            hrefLang={language.locale}
            lang={language.locale}
            onClick={preventInEditor}
            className={cx(
              "inline-flex min-h-11 items-center rounded-(--radius) px-3 font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-(--color-primary)",
              language.locale === "ar" && "font-[system-ui,sans-serif]",
            )}
          >
            {language.label}
          </a>
        ))
      : null;

  const menu = (
    <>
      {/* Without JavaScript the small-screen menu can't open: show its links instead. */}
      <noscript>
        <nav aria-label={labels.mainNavigation} className="basis-full md:hidden">
          <NavLinks nav={site.nav} />
        </nav>
      </noscript>
      <MobileMenu
        nav={site.nav}
        label={labels.mainNavigation}
        openLabel={labels.openMenu}
        closeLabel={labels.closeMenu}
        editing={editing}
      />
    </>
  );

  return (
    <header
      data-section="Header"
      data-variant={props.variant}
      className="relative border-b border-slate-200 bg-white"
    >
      {props.variant === "contact-bar" && (site.phone || site.whatsapp) ? (
        <div className="bg-(--color-primary) text-sm text-(--color-on-primary)">
          <Container className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 py-2">
            {site.phone ? (
              <a href={telHref(site.phone)} onClick={preventInEditor} className="hover:underline">
                {labels.phone}: <bdi dir="ltr">{formatPhone(site.phone)}</bdi>
              </a>
            ) : null}
            {site.whatsapp ? (
              <a
                href={whatsappHref(site.whatsapp)}
                onClick={preventInEditor}
                className="hover:underline"
              >
                {labels.whatsapp}: <bdi dir="ltr">{formatPhone(site.whatsapp)}</bdi>
              </a>
            ) : null}
          </Container>
        </div>
      ) : null}
      {centered ? (
        <Container className="flex flex-wrap items-center justify-between gap-3 py-3 md:flex-col md:justify-center">
          {brand}
          {desktopNav}
          {languages ? (
            <div className="flex items-center gap-1">
              {languages}
              {menu}
            </div>
          ) : (
            menu
          )}
        </Container>
      ) : (
        <Container className="flex flex-wrap items-center justify-between gap-3 py-3">
          {brand}
          <div className="flex items-center gap-3">
            {desktopNav}
            {button}
            {languages}
            {menu}
          </div>
        </Container>
      )}
    </header>
  );
}
