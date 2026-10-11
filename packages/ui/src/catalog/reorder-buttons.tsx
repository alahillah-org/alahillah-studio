"use client";

// Keyboard-accessible reordering without drag and drop (W3C APG pattern, research note
// 2026-10-07): "Move up" / "Move down" buttons named with the item and its position; the list
// announces the new position in a live region. The ends are disabled.
import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@alahillah/ui/components/button";

export function ReorderButtons({
  name,
  position,
  total,
  onMove,
}: {
  name: string;
  position: number;
  total: number;
  onMove: (by: -1 | 1) => void;
}) {
  const t = useTranslations("catalog");
  return (
    <div className="flex gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        disabled={position === 1}
        aria-label={t("moveUp", { name, position, total })}
        onClick={() => onMove(-1)}
      >
        <ArrowUp aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        disabled={position === total}
        aria-label={t("moveDown", { name, position, total })}
        onClick={() => onMove(1)}
      >
        <ArrowDown aria-hidden />
      </Button>
    </div>
  );
}
