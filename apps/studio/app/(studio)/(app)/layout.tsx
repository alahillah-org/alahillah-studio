"use client";

// Every studio screen with company data sits in this group: staff with a two-factor session only.
// The galleries (/dev/ui, /gallery) stay outside: sample data, no actions (decision 2026-10-06).
import { Button } from "@alahillah/ui/components/button";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import { StaffGate, useStaff } from "../../../components/staff-gate";

function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations("studio.shell");
  const { email, signOut } = useStaff();
  return (
    <div className="min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <nav aria-label={t("navigation")} className="flex items-center gap-4">
            <Link href="/" className="font-semibold">
              {t("studio")}
            </Link>
            <Link href="/" className="text-sm underline-offset-4 hover:underline">
              {t("library")}
            </Link>
            <Link href="/new" className="text-sm underline-offset-4 hover:underline">
              {t("newSite")}
            </Link>
            <Link href="/gallery" className="text-sm underline-offset-4 hover:underline">
              {t("sectionGallery")}
            </Link>
            <Link href="/dev/ui" className="text-sm underline-offset-4 hover:underline">
              {t("uiKit")}
            </Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground" dir="ltr">
              {email}
            </span>
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              {t("signOut")}
            </Button>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <StaffGate>
      <Shell>{children}</Shell>
    </StaffGate>
  );
}
