"use client";

// The section photo field (P1-17): replaces the typed photo id of every `photoField` (Header logo,
// Hero, About, Gallery items…). Staff pick one of the company's photos or a sample picture, or
// upload a new one with the catalog's checks (sniffed type, 10 MB, HEIC message, resize). The alt
// text is edited in the language being edited (ADR-0010: the other language keeps its own), with
// the English text under it on the Arabic side. A site without a company only offers placeholders,
// like a template. Uploads run as the signed-in staff member (RLS and storage policies decide).
import { uploadPhoto } from "@alahillah/data";
import { PLACEHOLDER_NAMES } from "@alahillah/sections";
import { failureKey, PHOTO_PROBLEM_KEYS, preparePhoto } from "@alahillah/ui/catalog";
import { Button } from "@alahillah/ui/components/button";
import { toast } from "@alahillah/ui/components/sonner";
import { FieldLabel } from "@puckeditor/core";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { LocalizedField, useEditedLocale } from "../../lib/editor/fields";
import {
  PLACEHOLDER_BASE,
  placeholderName,
  usePhotoPicker,
  type LibraryPhoto,
} from "../../lib/editor/photos";

/** A photo prop as Puck edits it: the alt text is already in the edited language. */
export type PhotoValue = {
  photoId: string;
  alt?: unknown;
  focal?: { x: number; y: number } | undefined;
};

const round3 = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
const FOCAL_STEP = 0.05;
/** Arrow keys move the point over the image's own pixels: Left is always the image's left. */
const FOCAL_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-FOCAL_STEP, 0],
  ArrowRight: [FOCAL_STEP, 0],
  ArrowUp: [0, -FOCAL_STEP],
  ArrowDown: [0, FOCAL_STEP],
};

function isPhotoValue(value: unknown): value is PhotoValue {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Record<string, unknown>)["photoId"] === "string"
  );
}

/** A company photo's own description in one language, to start the section's alt text with. */
function rowAlt(photo: LibraryPhoto, locale: "en" | "ar"): string | undefined {
  const alt = photo.row.alt as Partial<Record<"en" | "ar", unknown>> | null;
  const text = alt?.[locale];
  return typeof text === "string" && text.trim() !== "" ? text : undefined;
}

export function PhotoField({
  label,
  name,
  value,
  onChange,
  readOnly,
}: {
  label: string;
  name: string;
  value: unknown;
  onChange: (value: PhotoValue) => void;
  readOnly?: boolean | undefined;
}) {
  const t = useTranslations("studio.editor.photo");
  const tc = useTranslations("catalog");
  const te = useTranslations("studio.editor");
  const locale = useEditedLocale();
  const { library, client, addPhoto } = usePhotoPicker();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const altId = useId();

  const current = isPhotoValue(value) ? value : null;
  const companyId = library.companyId;
  const byId = new Map(library.photos.map((photo) => [photo.row.id, photo]));
  const placeholder = current ? placeholderName(current.photoId) : null;
  const company = current && !placeholder ? byId.get(current.photoId) : undefined;
  const preview = placeholder
    ? `${PLACEHOLDER_BASE}/${placeholder}.svg`
    : (company?.preview ?? null);
  const alt = typeof current?.alt === "string" ? current.alt : "";

  const choose = (photoId: string, startAlt?: string) => {
    if (photoId === current?.photoId) {
      setOpen(false);
      return;
    }
    // A different picture: its description starts from that photo's own (or empty), the other
    // language's starts empty (the merge drops it), and the focal point is in the middle again.
    onChange({ photoId, alt: startAlt ?? "" });
    setOpen(false);
  };

  const upload = async (file: File) => {
    if (!companyId) return;
    setBusy(true);
    try {
      const prepared = await preparePhoto(file);
      if (!prepared.ok) {
        toast.error(tc(`photo.${PHOTO_PROBLEM_KEYS[prepared.problem]}`));
        return;
      }
      const row = await uploadPhoto(client, { companyId, ...prepared.photo });
      // The canvas shows the upload from memory until the next load signs a link for it.
      addPhoto({ row, preview: URL.createObjectURL(prepared.photo.file) });
      choose(row.id, "");
      toast.success(t("uploaded"));
    } catch (error) {
      console.error("section photo upload failed", error);
      toast.error(tc("photo.uploadFailed", { reason: tc(failureKey(error)) }));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const x = current?.focal?.x ?? 0.5;
  const y = current?.focal?.y ?? 0.5;
  const setFocal = (focal: { x: number; y: number }) => {
    if (current) onChange({ ...current, alt, focal: { x: round3(focal.x), y: round3(focal.y) } });
  };
  const clickFocal = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) return; // Enter or Space: no position (the arrow keys move it)
    const box = event.currentTarget.getBoundingClientRect();
    setFocal({
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    });
  };
  const keyFocal = (event: KeyboardEvent<HTMLButtonElement>) => {
    const move = FOCAL_KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    setFocal({ x: x + move[0], y: y + move[1] });
  };
  const focalText = t("focalSet", { x: Math.round(x * 100), y: Math.round(y * 100) });

  return (
    <div className="space-y-3" data-testid="photo-field" data-photo-id={current?.photoId ?? ""}>
      <FieldLabel label={label} el="div" readOnly={readOnly ?? false}>
        {current && preview ? (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">{t("focal")}</p>
            <button
              type="button"
              onClick={clickFocal}
              onKeyDown={keyFocal}
              disabled={readOnly}
              aria-label={focalText}
              data-testid="photo-preview"
              className="focus-visible:outline-ring relative block w-full overflow-hidden rounded-md border focus-visible:outline-2"
            >
              <img src={preview} alt="" className="block w-full" />
              {/* The marker sits on the image's own pixels: same place in both reading directions. */}
              <span
                aria-hidden
                className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black/50 shadow"
                style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              />
            </button>
            <p className="text-xs">{focalText}</p>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm" role={current ? "alert" : undefined}>
            {current ? t("unavailable") : t("none")}
          </p>
        )}
      </FieldLabel>

      {current ? (
        <LocalizedField name={`${name}.alt`} localized>
          <label htmlFor={altId} className="block text-sm font-medium">
            {t("alt", { language: locale === "ar" ? te("arabic") : te("english") })}
          </label>
          <input
            id={altId}
            value={alt}
            maxLength={300}
            readOnly={readOnly}
            onChange={(event) => onChange({ ...current, alt: event.currentTarget.value })}
            aria-describedby={`${altId}-help`}
            className="mt-1 w-full rounded-md border px-2 py-1 text-sm"
          />
          <p id={`${altId}-help`} className="text-muted-foreground mt-1 text-xs">
            {t("altHelp")}
          </p>
        </LocalizedField>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={readOnly}
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((was) => !was)}
        >
          {open ? t("close") : t("choose")}
        </Button>
        {companyId ? (
          <>
            <input
              ref={input}
              type="file"
              // Listing types (not image/*) makes iPhones convert HEIC to JPEG when choosing.
              accept="image/jpeg,image/png,image/webp"
              hidden
              data-testid="photo-upload-input"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={readOnly || busy}
              onClick={() => input.current?.click()}
            >
              {busy ? t("uploading") : t("upload")}
            </Button>
          </>
        ) : null}
      </div>

      {open ? (
        <div id={listId} className="space-y-3" data-testid="photo-choices">
          {companyId ? (
            <section aria-label={t("companyPhotos")} className="space-y-1">
              <h3 className="text-xs font-semibold">{t("companyPhotos")}</h3>
              {library.photos.length === 0 ? (
                <p className="text-muted-foreground text-xs">{t("noCompanyPhotos")}</p>
              ) : (
                <ul className="grid grid-cols-3 gap-2">
                  {library.photos.map((photo, index) => (
                    <li key={photo.row.id}>
                      <Choice
                        src={photo.preview}
                        label={
                          rowAlt(photo, locale) ?? t("companyPhotoName", { number: index + 1 })
                        }
                        selected={current?.photoId === photo.row.id}
                        onPick={() => choose(photo.row.id, rowAlt(photo, locale))}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <p className="text-muted-foreground text-xs" data-testid="placeholders-only">
              {t("placeholdersOnly")}
            </p>
          )}
          <section aria-label={t("placeholders")} className="space-y-1">
            <h3 className="text-xs font-semibold">{t("placeholders")}</h3>
            <ul className="grid grid-cols-3 gap-2">
              {PLACEHOLDER_NAMES.map((placeholderId) => (
                <li key={placeholderId}>
                  <Choice
                    src={`${PLACEHOLDER_BASE}/${placeholderId}.svg`}
                    label={t("placeholderName", { name: placeholderId })}
                    selected={current?.photoId === `placeholder:${placeholderId}`}
                    onPick={() => choose(`placeholder:${placeholderId}`)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function Choice({
  src,
  label,
  selected,
  onPick,
}: {
  src: string | null;
  label: string;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={label}
      aria-pressed={selected}
      title={label}
      className="focus-visible:outline-ring block aspect-square w-full overflow-hidden rounded border bg-neutral-100 focus-visible:outline-2 aria-pressed:ring-2 aria-pressed:ring-blue-600"
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : null}
    </button>
  );
}
