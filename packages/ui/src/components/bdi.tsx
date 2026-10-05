import type { ComponentProps } from "react";

/**
 * Isolates text whose direction differs from the page (plan §22). Phone numbers, emails and SKUs
 * read left to right inside Arabic text (`dir="ltr"`, the default). Use `dir="auto"` for names
 * that may be in either script, and for prices from `formatAed`, which carry their own direction
 * marks.
 */
export function Bdi({
  dir = "ltr",
  ...props
}: Omit<ComponentProps<"bdi">, "dir"> & { dir?: "ltr" | "rtl" | "auto" }) {
  return <bdi dir={dir} {...props} />;
}
