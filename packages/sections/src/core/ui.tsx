// Shared building blocks for sections. Colours come only from the site theme's CSS variables
// (themeToCssVariables): --color-primary, --color-accent, --color-on-primary, --color-on-accent and
// --radius. Neutrals (slate) are not brand colours. Logical classes only (plan §22).
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { hasContent, Text } from "./bidi.tsx";

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export type Tone = "plain" | "tint" | "primary";

const TONES: Record<Tone, string> = {
  plain: "bg-white text-slate-900",
  tint: "bg-[color-mix(in_oklab,var(--color-primary)_6%,white)] text-slate-900",
  primary: "bg-(--color-primary) text-(--color-on-primary)",
};

/** A page section landmark, labelled by its heading when it has one. */
export function SectionShell({
  id,
  type,
  variant,
  tone = "plain",
  labelledBy,
  label,
  className,
  children,
}: {
  id: string;
  type: string;
  variant?: string;
  tone?: Tone;
  labelledBy?: string;
  label?: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <section
      id={`section-${id}`}
      data-section={type}
      data-variant={variant}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      className={cx(TONES[tone], "py-14 sm:py-20", className)}
    >
      {children}
    </section>
  );
}

export function Container({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return <div className={cx("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}

export function headingId(id: string): string {
  return `${id}-heading`;
}

export function Eyebrow({
  value,
  className,
}: {
  value: ReactNode;
  className?: string | undefined;
}) {
  if (!hasContent(value)) return null;
  return (
    <p className={cx("text-sm font-semibold text-(--color-primary)", className)}>
      <Text value={value} />
    </p>
  );
}

/** Body text: plain strings split into paragraphs on blank lines. */
export function Paragraphs({
  value,
  className,
}: {
  value: ReactNode;
  className?: string | undefined;
}) {
  if (!hasContent(value)) return null;
  if (typeof value !== "string") return <div className={className}>{value}</div>;
  return (
    <div className={cx("space-y-4", className)}>
      {value
        .split(/\n\s*\n/)
        .filter((paragraph) => paragraph.trim() !== "")
        .map((paragraph, index) => (
          <p key={index}>
            <Text value={paragraph.trim()} />
          </p>
        ))}
    </div>
  );
}

export type ActionStyle = "primary" | "accent" | "outline" | "light";

const ACTIONS: Record<ActionStyle, string> = {
  primary: "bg-(--color-primary) text-(--color-on-primary) hover:opacity-90",
  accent: "bg-(--color-accent) text-(--color-on-accent) hover:opacity-90",
  outline:
    "border-2 border-(--color-primary) text-(--color-primary) hover:bg-[color-mix(in_oklab,var(--color-primary)_8%,white)]",
  light: "bg-white text-slate-900 hover:bg-slate-100",
};

/**
 * A link styled as a button (calls to action are links: tel:, wa.me, pages). With `external` (the
 * screen-reader note), it opens another website in a new tab, without `window.opener` or a Referer.
 */
export function ActionLink({
  href,
  style = "primary",
  icon,
  editing,
  children,
  className,
  label,
  external,
}: {
  href: string;
  style?: ActionStyle;
  icon?: ReactNode;
  editing?: boolean | undefined;
  children: ReactNode;
  className?: string | undefined;
  label?: string;
  external?: string | undefined;
}) {
  return (
    <a
      href={href}
      // An aria-label replaces the link's content, so it carries the new-tab note itself.
      aria-label={label && external ? `${label} ${external}` : label}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      // On the editor canvas a click selects the section instead of leaving the page.
      onClick={editing ? (event) => event.preventDefault() : undefined}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-(--radius) px-5 py-2.5 font-semibold transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary) motion-reduce:transition-none",
        ACTIONS[style],
        className,
      )}
    >
      {icon}
      {children}
      {external ? (
        <>
          {/* Points towards the reading direction: mirrored in Arabic. */}
          <ArrowUpRight aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
          <span className="sr-only"> {external}</span>
        </>
      ) : null}
    </a>
  );
}
