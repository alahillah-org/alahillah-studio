"use client";

// Click-to-load map (decision 2026-10-05): nothing is requested from OpenStreetMap until the visitor
// asks for the map, and the notice says that their IP address goes to OpenStreetMap (UAE PDPL).
import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function MapEmbed({
  lat,
  lng,
  title,
  showLabel,
  notice,
  editing,
}: {
  lat: number;
  lng: number;
  title: string;
  showLabel: string;
  notice: string;
  editing?: boolean | undefined;
}) {
  const [shown, setShown] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // The button disappears when the map loads: move keyboard focus to the map, not to <body>.
  useEffect(() => {
    if (shown) frame.current?.focus();
  }, [shown]);
  if (shown) {
    const d = 0.005;
    const bbox = [lng - d, lat - d, lng + d, lat + d].map((value) => value.toFixed(5)).join(",");
    const src = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat.toFixed(5)}%2C${lng.toFixed(5)}`;
    return (
      <iframe
        ref={frame}
        title={title}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer"
        // A third-party frame on every customer site: scripts for the map, links in new tabs,
        // no top-level navigation, forms or delegated browser features (security review P1-06).
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        allow=""
        className="aspect-[4/3] w-full rounded-(--radius) border border-slate-200"
      />
    );
  }
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-4 rounded-(--radius) border border-slate-200 bg-slate-100 p-6 text-center">
      <MapPin aria-hidden className="size-10 text-(--color-primary)" />
      <button
        type="button"
        onClick={() => {
          if (!editing) setShown(true);
        }}
        className="inline-flex min-h-11 items-center rounded-[var(--btn-radius,var(--radius))] bg-(--color-primary) px-5 font-semibold text-(--color-on-primary) hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
      >
        {showLabel}
      </button>
      <p className="max-w-sm text-sm text-slate-600">{notice}</p>
    </div>
  );
}
