// Shared building blocks for sections. Colours come only from the site theme's CSS variables
// (themeToCssVariables): --color-primary, --color-accent, --color-on-primary, --color-on-accent and
// --radius. Neutrals (slate) are not brand colours. Logical classes only (plan §22).
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { hasContent, Text } from "./bidi.tsx";

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/*
 * Optional theme tokens (P1-19): sites that don't set them get these fallbacks, which are the
 * values sections used before the tokens existed, so their look doesn't change.
 */
/** Section padding: the `density` token, else today's py-14 / sm:py-20. */
export const SECTION_PADDING = "py-[var(--section-py,3.5rem)] sm:py-[var(--section-py-sm,5rem)]";
/** Button corners: the `buttonStyle` token, else the theme radius. */
export const BUTTON_RADIUS = "rounded-[var(--btn-radius,var(--radius))]";
/** Card elevation: the `shadow` token, else Tailwind's shadow-sm. */
export const CARD_SHADOW =
  "shadow-[var(--card-shadow,0_1px_3px_0_rgb(0_0_0/0.1),0_1px_2px_-1px_rgb(0_0_0/0.1))]";

export type Tone = "plain" | "tint" | "gradient" | "primary";

const TONES: Record<Tone, string> = {
  plain: "bg-white text-slate-900",
  tint: "bg-[color-mix(in_oklab,var(--color-primary)_6%,white)] text-slate-900",
  gradient:
    "bg-linear-to-b from-[color-mix(in_oklab,var(--color-primary)_6%,white)] to-white text-slate-900",
  primary: "bg-(--color-primary) text-(--color-on-primary)",
};

/** A section's background: its `background` prop when set, else the tone it always had. */
export function toneFor(
  background: "plain" | "tint" | "gradient" | undefined,
  fallback: Tone,
): Tone {
  return background ?? fallback;
}

/** Card surfaces: a hairline border, or white with the theme's shadow. */
export const CARD_SURFACES = {
  outlined: "border border-slate-200 bg-white",
  elevated: `bg-white ${CARD_SHADOW}`,
} as const;

/**
 * Columns for an automatic card grid: every row full, or the last one centred, never one card
 * alone after full rows when another count would avoid it (P1-19 acceptance criterion 3).
 */
export function autoColumns(count: number): 1 | 2 | 3 | 4 {
  if (count <= 4) return Math.max(1, count) as 1 | 2 | 3 | 4;
  if (count % 4 === 0) return 4;
  if (count % 3 === 0) return 3;
  return count % 3 === 2 ? 3 : 4;
}

// Whole class names (Tailwind only sees complete strings). gap-6 is 1.5rem.
const AUTO_ITEM: Record<1 | 2 | 3 | 4, string> = {
  1: "basis-full sm:basis-[calc((100%-1.5rem)/2)] lg:basis-[calc((100%-3rem)/3)]",
  2: "basis-full sm:basis-[calc((100%-1.5rem)/2)]",
  3: "basis-full sm:basis-[calc((100%-1.5rem)/2)] lg:basis-[calc((100%-3rem)/3)]",
  4: "basis-full sm:basis-[calc((100%-1.5rem)/2)] lg:basis-[calc((100%-4.5rem)/4)]",
};

/** Classes for a card list and its items: the section's fixed grid, or the automatic one. */
export function cardGrid(
  layout: "fixed" | "auto" | undefined,
  count: number,
  fixed: string,
): { list: string; item: string } {
  if (layout !== "auto") return { list: cx("grid gap-6", fixed), item: "" };
  return {
    list: "flex flex-wrap justify-center gap-6",
    item: cx("shrink-0 grow-0", AUTO_ITEM[autoColumns(count)]),
  };
}

/** A page section landmark, labelled by its heading when it has one. */
export function SectionShell({
  id,
  type,
  variant,
  tone = "plain",
  labelledBy,
  label,
  padding,
  className,
  children,
}: {
  id: string;
  type: string;
  variant?: string;
  tone?: Tone;
  labelledBy?: string;
  label?: string;
  /**
   * Replaces SECTION_PADDING for a section with its own. Never add a py- class through className
   * instead: the stylesheet puts the arbitrary SECTION_PADDING class after py-24, so it would win.
   */
  padding?: string;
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
      className={cx(TONES[tone], padding ?? SECTION_PADDING, className)}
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

export type ActionStyle =
  "primary" | "accent" | "outline" | "light" | "onPrimary" | "outlineOnPrimary";

const ACTIONS: Record<ActionStyle, string> = {
  primary: "bg-(--color-primary) text-(--color-on-primary) hover:opacity-90",
  accent: "bg-(--color-accent) text-(--color-on-accent) hover:opacity-90",
  outline:
    "border-2 border-(--color-primary) text-(--color-primary) hover:bg-[color-mix(in_oklab,var(--color-primary)_8%,white)]",
  light: "bg-white text-slate-900 hover:bg-slate-100",
  /*
   * On a primary-colour section: the colours swap. The shared focus outline is the primary colour
   * and would vanish there, so these two add a ring in the text colour.
   */
  onPrimary:
    "bg-(--color-on-primary) text-(--color-primary) hover:opacity-90 focus-visible:ring-2 focus-visible:ring-(--color-on-primary) focus-visible:ring-offset-2 focus-visible:ring-offset-(--color-primary)",
  outlineOnPrimary:
    "border-2 border-[color-mix(in_oklab,var(--color-on-primary)_60%,transparent)] text-(--color-on-primary) hover:bg-[color-mix(in_oklab,var(--color-on-primary)_12%,transparent)] focus-visible:ring-2 focus-visible:ring-(--color-on-primary)",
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
        BUTTON_RADIUS,
        "inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 font-semibold transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary) motion-reduce:transition-none",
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
