"use client";

// A service (P1-08): every text in English and Arabic, category, photo, featured, visible. Values
// are checked by the same Zod schema the database checks mirror (@alahillah/data serviceUpdate).
import { photoUpdate, serviceUpdate, updatePhoto, type DataClient } from "@alahillah/data";
import { Button } from "@alahillah/ui/components/button";
import { Label } from "@alahillah/ui/components/label";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "use-intl";
import { BilingualField } from "./bilingual-field.tsx";
import { formProblems, type FormProblem, type ProblemField } from "./form-problems.ts";
import { PhotoPicker } from "./photo-picker.tsx";
import {
  failureKey,
  itemLabel,
  textOf,
  type Category,
  type Localized,
  type Photo,
  type Service,
} from "./use-catalog.ts";

export type ServiceDraft = {
  name: Localized;
  short_desc: Localized;
  body: Localized;
  price_label: Localized;
  category_id: string | null;
  photo_id: string | null;
  featured: boolean;
  visible: boolean;
};

const both = (value: unknown): Localized => ({ en: textOf(value, "en"), ar: textOf(value, "ar") });
const same = (a: Localized, b: Localized) =>
  (a.en ?? "") === (b.en ?? "") && (a.ar ?? "") === (b.ar ?? "");

/** The label each problem names (catalog messages). */
const FIELD_LABELS = {
  name: "fields.name",
  shortDesc: "fields.shortDesc",
  body: "fields.body",
  priceLabel: "fields.priceLabel",
  alt: "photo.alt",
} as const satisfies Record<ProblemField, string>;

export function ServiceForm({
  client,
  companyId,
  service,
  categories,
  removedCategories,
  photo,
  preview,
  onSave,
  onCancel,
  onError,
}: {
  client: DataClient;
  companyId: string;
  service: Service | null;
  categories: Category[];
  /** Removed in the last 30 days: a service can still point at one until it is changed. */
  removedCategories: Category[];
  photo: Photo | null;
  preview: string | null;
  onSave: (draft: ServiceDraft) => Promise<boolean>;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const t = useTranslations("catalog");
  const uiLocale = useLocale().startsWith("ar") ? "ar" : "en";
  const [draft, setDraft] = useState<ServiceDraft>({
    name: both(service?.name),
    short_desc: both(service?.short_desc),
    body: both(service?.body),
    price_label: both(service?.price_label),
    category_id: service?.category_id ?? null,
    photo_id: service?.photo_id ?? null,
    featured: service?.featured ?? false,
    visible: service?.visible ?? true,
  });
  const [currentPhoto, setCurrentPhoto] = useState<{ photo: Photo | null; preview: string | null }>(
    {
      photo,
      preview,
    },
  );
  // The photo description is saved with the form (code review P1-08 M2: never lost silently).
  const [alt, setAlt] = useState<Localized>(both(photo?.alt));
  const [problems, setProblems] = useState<FormProblem[]>([]);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ServiceDraft>(key: K, value: ServiceDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // The database's own rules, checked first so the form can say what is wrong.
    const checked = serviceUpdate.safeParse(draft);
    const photoNow = currentPhoto.photo;
    const altChecked = photoNow ? photoUpdate.safeParse({ alt }) : null;
    const found = formProblems([
      ...(checked.success ? [] : checked.error.issues),
      ...(altChecked && !altChecked.success ? altChecked.error.issues : []),
    ]);
    setProblems(found);
    if (found.length > 0) return;
    setBusy(true);
    try {
      if (photoNow && !same(alt, both(photoNow.alt))) {
        setCurrentPhoto({
          photo: await updatePhoto(client, photoNow.id, { alt }),
          preview: currentPhoto.preview,
        });
      }
    } catch (error) {
      console.error("photo description not saved", error);
      onError(t("saveFailed", { reason: t(failureKey(error)) }));
      setBusy(false);
      return;
    }
    const saved = await onSave(draft);
    setBusy(false);
    if (saved) onCancel();
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className="space-y-5 rounded-lg border p-4"
    >
      <h3 className="font-semibold">{service ? t("editService") : t("newService")}</h3>
      <BilingualField
        id="service-name"
        label={t("fields.name")}
        value={draft.name}
        maxLength={200}
        onChange={(value) => set("name", value)}
      />
      <BilingualField
        id="service-short-desc"
        label={t("fields.shortDesc")}
        value={draft.short_desc}
        maxLength={300}
        onChange={(value) => set("short_desc", value)}
      />
      <BilingualField
        id="service-body"
        label={t("fields.body")}
        help={t("fields.bodyHelp")}
        value={draft.body}
        maxLength={5000}
        multiline
        onChange={(value) => set("body", value)}
      />
      <BilingualField
        id="service-price-label"
        label={t("fields.priceLabel")}
        help={t("fields.priceLabelHelp")}
        value={draft.price_label}
        maxLength={100}
        onChange={(value) => set("price_label", value)}
      />
      <div className="space-y-1">
        <Label htmlFor="service-category">{t("fields.category")}</Label>
        <select
          id="service-category"
          className="h-9 w-full rounded-md border bg-transparent px-2 text-sm"
          value={draft.category_id ?? ""}
          onChange={(event) => set("category_id", event.target.value || null)}
        >
          <option value="">{t("fields.noCategory")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {itemLabel(category.name, uiLocale)}
            </option>
          ))}
          {removedCategories
            .filter((category) => category.id === draft.category_id)
            .map((category) => (
              <option key={category.id} value={category.id}>
                {t("fields.removedCategory", { name: itemLabel(category.name, uiLocale) })}
              </option>
            ))}
        </select>
      </div>
      <PhotoPicker
        client={client}
        companyId={companyId}
        photo={currentPhoto.photo}
        preview={currentPhoto.preview}
        alt={alt}
        onAltChange={setAlt}
        onError={onError}
        onChange={(next, nextPreview) => {
          setCurrentPhoto({ photo: next, preview: nextPreview });
          if (next?.id !== currentPhoto.photo?.id) setAlt(both(next?.alt));
          set("photo_id", next?.id ?? null);
        }}
      />
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.featured}
            onChange={(event) => set("featured", event.target.checked)}
          />
          {t("fields.featured")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.visible}
            onChange={(event) => set("visible", event.target.checked)}
          />
          {t("fields.visible")}
        </label>
        <p className="text-muted-foreground text-sm">{t("fields.visibleHelp")}</p>
      </div>
      {problems.length > 0 ? (
        <ul
          role="alert"
          className="text-destructive list-disc ps-5 text-sm [overflow-wrap:anywhere]"
        >
          {problems.map((problem) => (
            <li key={`${problem.field ?? "form"}-${problem.kind}`}>
              {problem.field
                ? t(`problems.${problem.kind}`, { field: t(FIELD_LABELS[problem.field]) })
                : t("problems.general")}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? t("saving") : t("save")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
