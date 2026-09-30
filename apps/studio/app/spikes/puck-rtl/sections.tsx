/**
 * P0-01 spike sample sections. Throwaway: the real library is P1-06 in
 * packages/sections. Plain React: no Puck import (ADR-0004). Text arrives
 * already resolved for one locale, as a ReactNode because Puck turns inline-
 * editable strings and rich text into elements inside the editor. Direction
 * comes from the canvas document's `dir`, so only logical classes are used.
 */
import type { ReactNode } from "react";
import { formatAed, type Locale } from "@alahillah/i18n";
import { t } from "./messages";

export interface HeroProps {
  locale: Locale;
  variant: "centered" | "split";
  title: ReactNode;
  subtitle: ReactNode;
  phone: string;
}

export function Hero({ locale, variant, title, subtitle, phone }: HeroProps) {
  const label = t("callUs", locale);
  if (variant === "split") {
    return (
      <section className="grid gap-6 bg-sky-50 px-6 py-12 md:grid-cols-2 md:items-center">
        <div className="text-start">
          <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-neutral-700">{subtitle}</p>
        </div>
        <div className="rounded-s-2xl border-s-4 border-sky-500 bg-white p-6">
          <p className="text-sm text-neutral-500">{label}</p>
          <bdi dir="ltr" className="text-2xl font-semibold">
            {phone}
          </bdi>
        </div>
      </section>
    );
  }
  return (
    <section className="bg-sky-50 px-6 py-16 text-center">
      <h1 className="text-3xl font-bold md:text-5xl">{title}</h1>
      <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-neutral-700">{subtitle}</p>
      <p className="mt-6">
        {label}:{" "}
        <bdi dir="ltr" className="font-semibold">
          {phone}
        </bdi>
      </p>
    </section>
  );
}

export interface FeatureItem {
  id: string;
  title: ReactNode;
  text: ReactNode;
  price: number;
}

export function FeatureList({
  locale,
  heading,
  items,
}: {
  locale: Locale;
  heading: ReactNode;
  items: FeatureItem[];
}) {
  return (
    <section className="px-6 py-12">
      <h2 className="text-start text-2xl font-bold">{heading}</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => (
          <li key={`${item.id}:${index}`} className="rounded-xl border border-neutral-200 p-5">
            <h3 className="text-lg font-semibold">{item.title}</h3>
            <p className="mt-2 leading-relaxed text-neutral-700">{item.text}</p>
            <p className="mt-3 font-semibold text-sky-700">
              <bdi dir="ltr">{formatAed(item.price, locale)}</bdi>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface FaqItem {
  id: string;
  question: ReactNode;
  answer: ReactNode;
}

export function Faq({ heading, items }: { heading: ReactNode; items: FaqItem[] }) {
  return (
    <section className="px-6 py-12">
      <h2 className="text-start text-2xl font-bold">{heading}</h2>
      <dl className="mt-6 divide-y divide-neutral-200">
        {items.map((item, index) => (
          <div key={`${item.id}:${index}`} className="py-4">
            <dt className="font-semibold">{item.question}</dt>
            <dd className="mt-2 leading-relaxed text-neutral-700">{item.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
