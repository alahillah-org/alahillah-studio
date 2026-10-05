"use client";

// A CSS scroll-snap carousel (no library; research note 2026-10-05 §4). It scrolls in the reading
// direction by itself; the buttons scroll one view at a time, mirrored in Arabic. No autoplay.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import type { Direction } from "@alahillah/i18n";
import type { GalleryImage, GalleryLabels } from "./types.ts";

export function Carousel({
  images,
  labels,
  dir,
}: {
  images: GalleryImage[];
  labels: Pick<GalleryLabels, "gallery" | "previous" | "next">;
  dir: Direction;
}) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (by: 1 | -1) => {
    const element = track.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // scrollLeft runs negative in right-to-left boxes, so "forward" is leftwards there.
    const sign = dir === "rtl" ? -1 : 1;
    element.scrollBy({
      left: sign * by * element.clientWidth * 0.8,
      behavior: reduced ? "auto" : "smooth",
    });
  };
  const button =
    "inline-flex size-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)";

  return (
    <div className="mt-10">
      {/* The scroll box is a labelled, focusable region (arrow keys scroll it); the list inside keeps its list semantics. */}
      <div
        ref={track}
        tabIndex={0}
        role="region"
        aria-label={labels.gallery}
        className="snap-x snap-mandatory overflow-x-auto scroll-smooth pb-4 focus-visible:outline-2 focus-visible:outline-(--color-primary) motion-reduce:scroll-auto"
      >
        <ul className="flex gap-4">
          {images.map((image) => (
            <li key={image.id} className="w-4/5 shrink-0 snap-start sm:w-1/2 lg:w-1/3">
              <figure>
                <div className="aspect-[4/3] overflow-hidden rounded-(--radius) bg-slate-100">
                  <img
                    src={image.src}
                    srcSet={image.srcSet}
                    width={image.width}
                    height={image.height}
                    alt={image.alt}
                    loading="lazy"
                    decoding="async"
                    style={{ objectPosition: image.position }}
                    className="size-full object-cover"
                  />
                </div>
                {image.caption ? (
                  <figcaption className="mt-2 text-slate-700">{image.caption}</figcaption>
                ) : null}
              </figure>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-2 flex justify-end gap-3">
        <button type="button" onClick={() => scroll(-1)} className={button}>
          <ChevronLeft aria-hidden className="size-5 rtl:-scale-x-100" />
          <span className="sr-only">{labels.previous}</span>
        </button>
        <button type="button" onClick={() => scroll(1)} className={button}>
          <ChevronRight aria-hidden className="size-5 rtl:-scale-x-100" />
          <span className="sr-only">{labels.next}</span>
        </button>
      </div>
    </div>
  );
}
