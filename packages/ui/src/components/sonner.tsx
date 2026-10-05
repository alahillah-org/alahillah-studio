"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner, toast, type ToasterProps } from "sonner";
import { useTranslations } from "use-intl";

import { useUiLocale } from "@alahillah/ui/components/direction";

/**
 * Toasts in the bottom inline-end corner: bottom right in English, bottom left in Arabic.
 * Sonner's `position` is physical, so it is chosen from the direction (P1-03). Rewritten from the
 * generated wrapper, which needed next-themes; the studio and portal are light only.
 */
function Toaster({ toastOptions, ...props }: ToasterProps) {
  const { dir } = useUiLocale();
  const t = useTranslations("common");
  return (
    <Sonner
      theme="light"
      dir={dir}
      position={dir === "rtl" ? "bottom-left" : "bottom-right"}
      containerAriaLabel={t("notifications")}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as CSSProperties
      }
      toastOptions={{ closeButtonAriaLabel: t("closeNotification"), ...toastOptions }}
      {...props}
    />
  );
}

export { Toaster, toast };
