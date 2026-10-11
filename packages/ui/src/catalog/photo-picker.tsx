"use client";

// A service's photo (P1-08): choose a file (checked by its bytes, ≤ 10 MB, resized and re-encoded
// in the browser), upload it to the company's own folder, describe it in both languages (saved with
// the service form) and click it, or use the arrow keys, to set the focal point. Users never choose
// a storage path.
import { updatePhoto, uploadPhoto, type DataClient } from "@alahillah/data";
import { Button } from "@alahillah/ui/components/button";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useTranslations } from "use-intl";
import { BilingualField } from "./bilingual-field.tsx";
import { preparePhoto, type PhotoProblem } from "./image.ts";
import { failureKey, type Localized, type Photo } from "./use-catalog.ts";

const PROBLEM_KEYS: Record<PhotoProblem, "tooLarge" | "heic" | "wrongType" | "unreadable"> = {
  size: "tooLarge",
  heic: "heic",
  type: "wrongType",
  decode: "unreadable",
};

/** A focal coordinate with at most three decimals (the database column is numeric(4,3)). */
const round3 = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;

/** How far one arrow key press moves the focal point (a fraction of the image). */
const FOCAL_STEP = 0.05;

/**
 * The arrow keys move the point over the image's own pixels, so Left is always towards the
 * image's left edge, in both reading directions (like the marker below).
 */
const FOCAL_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-FOCAL_STEP, 0],
  ArrowRight: [FOCAL_STEP, 0],
  ArrowUp: [0, -FOCAL_STEP],
  ArrowDown: [0, FOCAL_STEP],
};

export function PhotoPicker({
  client,
  companyId,
  photo,
  preview,
  alt,
  onAltChange,
  onChange,
  onError,
}: {
  client: DataClient;
  companyId: string;
  photo: Photo | null;
  preview: string | null;
  /** The photo's description: a draft the service form saves with the service. */
  alt: Localized;
  onAltChange: (alt: Localized) => void;
  /** The new photo (or null when removed from the service). */
  onChange: (photo: Photo | null, preview: string | null) => void;
  onError: (message: string) => void;
}) {
  const t = useTranslations("catalog");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // The local preview of a fresh upload, released when replaced or when the form closes.
  const objectUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  const choose = async (file: File) => {
    setBusy(true);
    try {
      const prepared = await preparePhoto(file);
      if (!prepared.ok) {
        onError(t(`photo.${PROBLEM_KEYS[prepared.problem]}`));
        return;
      }
      const row = await uploadPhoto(client, { companyId, ...prepared.photo });
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(prepared.photo.file);
      onChange(row, objectUrl.current);
    } catch (error) {
      console.error("photo upload failed", error);
      onError(t("photo.uploadFailed", { reason: t(failureKey(error)) }));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const saveFocal = async (focal: { focal_x: number; focal_y: number }) => {
    if (!photo) return;
    try {
      onChange(await updatePhoto(client, photo.id, focal), preview);
    } catch (error) {
      console.error("focal point not saved", error);
      onError(t("saveFailed", { reason: t(failureKey(error)) }));
    }
  };

  const x = Number(photo?.focal_x ?? 0.5);
  const y = Number(photo?.focal_y ?? 0.5);

  const clickFocal = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) return; // Enter or Space: no position (the arrow keys move it)
    const box = event.currentTarget.getBoundingClientRect();
    void saveFocal({
      focal_x: round3((event.clientX - box.left) / box.width),
      focal_y: round3((event.clientY - box.top) / box.height),
    });
  };

  const keyFocal = (event: KeyboardEvent<HTMLButtonElement>) => {
    const move = FOCAL_KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    void saveFocal({ focal_x: round3(x + move[0]), focal_y: round3(y + move[1]) });
  };

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{t("fields.photo")}</legend>
      {photo && preview ? (
        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">{t("photo.focal")}</p>
          <button
            type="button"
            onClick={clickFocal}
            onKeyDown={keyFocal}
            className="focus-visible:outline-ring relative block w-full max-w-sm overflow-hidden rounded-md border focus-visible:outline-2"
            aria-label={t("photo.focalSet", { x: Math.round(x * 100), y: Math.round(y * 100) })}
          >
            <img src={preview} alt="" className="block w-full" />
            {/* The marker sits on the image's own pixels: same place in both reading directions. */}
            <span
              aria-hidden
              data-testid="focal-marker"
              className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black/50 shadow"
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
            />
          </button>
          <p className="text-sm" data-testid="focal-text">
            {t("photo.focalSet", { x: Math.round(x * 100), y: Math.round(y * 100) })}
          </p>
          <BilingualField
            id={`photo-${photo.id}-alt`}
            label={t("photo.alt")}
            help={t("photo.altHelp")}
            value={alt}
            maxLength={300}
            onChange={onAltChange}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={() => onChange(null, null)}>
              {t("photo.remove")}
            </Button>
          </div>
        </div>
      ) : null}
      <input
        ref={input}
        id={`photo-input-${companyId}`}
        type="file"
        // Listing types (not image/*) makes iPhones convert HEIC to JPEG when choosing.
        accept="image/jpeg,image/png,image/webp"
        // Out of the accessibility tree and tab order: the button below opens it (axe "label").
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void choose(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? t("photo.uploading") : photo ? t("photo.change") : t("photo.choose")}
      </Button>
    </fieldset>
  );
}
