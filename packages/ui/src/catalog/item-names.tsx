"use client";

import { textOf } from "./use-catalog.ts";

/** An item's English and Arabic names, each in its own direction. */
export function ItemNames({ name }: { name: unknown }) {
  const en = textOf(name, "en");
  const ar = textOf(name, "ar");
  return (
    <span className="flex min-w-0 flex-col">
      {en ? (
        <bdi lang="en" dir="ltr" className="font-medium [overflow-wrap:anywhere]">
          {en}
        </bdi>
      ) : null}
      {ar ? (
        <bdi lang="ar" dir="rtl" className="text-muted-foreground [overflow-wrap:anywhere]">
          {ar}
        </bdi>
      ) : null}
    </span>
  );
}
