// @alahillah/ui: shared RTL-ready components (shadcn/ui on Radix) for the studio and the portal.
// Mount a <UiLocaleProvider> and a use-intl/next-intl provider with the `common` messages at the
// app root: Dialog, Sheet, Select and Toaster need them, and Radix (Tabs, menus) reads its
// direction from the provider. Customer sites use the fonts (`@alahillah/ui/fonts/*.css`), not
// these components.
export * from "./components/badge.tsx";
export * from "./components/bdi.tsx";
export * from "./components/button.tsx";
export * from "./components/card.tsx";
export * from "./components/checkbox.tsx";
export * from "./components/dialog.tsx";
export * from "./components/direction.tsx";
export * from "./components/field.tsx";
export * from "./components/input.tsx";
export * from "./components/label.tsx";
export * from "./components/select.tsx";
export * from "./components/separator.tsx";
export * from "./components/sheet.tsx";
export * from "./components/sonner.tsx";
export * from "./components/switch.tsx";
export * from "./components/table.tsx";
export * from "./components/tabs.tsx";
export * from "./components/textarea.tsx";
export { FLIP_IN_RTL } from "./lib/icons.ts";
export { cn } from "./lib/utils.ts";
