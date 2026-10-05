"use client";

// Grid with a lightbox: a native modal <dialog> (inert page, Escape closes, focus stays inside).
// Arrow keys and swipes follow the reading direction: in Arabic, ← is the next photo. Without
// JavaScript each thumbnail is a plain link to the full photo.
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Direction } from "@alahillah/i18n";
import type { GalleryImage, GalleryLabels } from "./types.ts";

export function LightboxGrid({
  images,
  labels,
  counterTexts,
  dir,
  editing,
}: {
  images: GalleryImage[];
  labels: GalleryLabels;
  /** "Photo 1 of 6"… one per image, formatted on the server in the page language. */
  counterTexts: string[];
  dir: Direction;
  editing?: boolean | undefined;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const swipeStart = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const total = images.length;
  const current = images[index];

  const open = (at: number, from: HTMLElement) => {
    opener.current = from;
    setIndex(at);
    dialog.current?.showModal();
  };
  const step = (by: 1 | -1) => setIndex((value) => (value + by + total) % total);
  // Physical keys map to logical steps: → is "next" in English, "previous" in Arabic.
  const forward = dir === "rtl" ? -1 : 1;

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(forward === 1 ? 1 : -1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(forward === 1 ? -1 : 1);
    }
  };
  const onPointerDown = (event: PointerEvent) => {
    swipeStart.current = event.clientX;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (swipeStart.current === null) return;
    const dx = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) < 50) return;
    // Swiping towards the start of the line shows the next photo.
    const towardsStart = dir === "rtl" ? dx > 0 : dx < 0;
    step(towardsStart ? 1 : -1);
  };

  const button =
    "inline-flex size-12 items-center justify-center rounded-full bg-white/90 text-slate-900 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

  return (
    <>
      <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        {images.map((image, at) => (
          <li key={image.id}>
            <a
              href={image.src}
              onClick={(event) => {
                event.preventDefault();
                if (!editing) open(at, event.currentTarget);
              }}
              className="group block aspect-square overflow-hidden rounded-(--radius) bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
            >
              <img
                src={image.src}
                srcSet={image.srcSet}
                width={image.width}
                height={image.height}
                alt={image.alt}
                loading="lazy"
                decoding="async"
                style={{ objectPosition: image.position }}
                className="size-full object-cover transition-transform group-hover:scale-105 motion-reduce:transition-none"
              />
              <span className="sr-only">
                {labels.openPhoto}: {counterTexts[at]}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label={labels.gallery}
        onKeyDown={onKeyDown}
        onClose={() => opener.current?.focus()}
        className="m-auto size-full max-h-none max-w-none bg-slate-950/95 p-0 text-white backdrop:bg-slate-950/80"
      >
        <div
          // Horizontal drags are swipes, not scrolls, so pointer events aren't cancelled.
          className="flex size-full touch-pan-y flex-col"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          <div className="flex items-center justify-between gap-4 p-4">
            <p aria-live="polite" className="text-sm">
              {counterTexts[index]}
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => dialog.current?.close()}
              className={button}
            >
              <X aria-hidden className="size-6" />
              <span className="sr-only">{labels.closePhoto}</span>
            </button>
          </div>
          <figure className="flex min-h-0 grow flex-col items-center justify-center gap-3 px-4">
            {current ? (
              <>
                <img
                  src={current.src}
                  srcSet={current.srcSet}
                  width={current.width}
                  height={current.height}
                  alt={current.alt}
                  className="max-h-[75vh] w-auto max-w-full object-contain"
                />
                {current.caption ? (
                  <figcaption className="text-center">{current.caption}</figcaption>
                ) : null}
              </>
            ) : null}
          </figure>
          <div className="flex items-center justify-center gap-6 p-4">
            {/* In DOM order "previous" comes first, so it sits at the start in both directions. */}
            <button type="button" onClick={() => step(-1)} className={button}>
              <ChevronLeft aria-hidden className="size-6 rtl:-scale-x-100" />
              <span className="sr-only">{labels.previousPhoto}</span>
            </button>
            <button type="button" onClick={() => step(1)} className={button}>
              <ChevronRight aria-hidden className="size-6 rtl:-scale-x-100" />
              <span className="sr-only">{labels.nextPhoto}</span>
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
