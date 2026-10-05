import { formatNumber } from "@alahillah/i18n";
import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Container, headingId, Paragraphs, SectionShell } from "../core/ui.tsx";
import { Carousel } from "./carousel.tsx";
import { LightboxGrid } from "./lightbox.tsx";
import type { gallerySchema } from "./schema.ts";
import type { GalleryImage } from "./types.ts";

type GalleryProps = Projected<z.output<typeof gallerySchema>>;

export function Gallery({ props, ctx }: SectionArgs<GalleryProps>) {
  const { id, variant } = props;
  const { labels, locale } = ctx;
  const images: GalleryImage[] = props.items.flatMap((item) => {
    const image = ctx.resolveImage(item.photo);
    if (!image) return [];
    return [
      hasContent(item.caption)
        ? { ...image, id: item.id, caption: <Text value={item.caption} /> }
        : { ...image, id: item.id },
    ];
  });
  if (images.length === 0) return null;
  const counterTexts = images.map(
    (_, at) =>
      `${labels.photoCounter} ${formatNumber(at + 1, locale)} ${labels.of} ${formatNumber(images.length, locale)}`,
  );
  return (
    <SectionShell id={id} type="Gallery" variant={variant} labelledBy={headingId(id)}>
      <Container>
        <div className="max-w-3xl text-start">
          <h2
            id={headingId(id)}
            className="font-heading text-3xl font-bold text-balance sm:text-4xl"
          >
            <Text value={props.heading} />
          </h2>
          {hasContent(props.intro) ? (
            <Paragraphs value={props.intro} className="mt-4 text-lg text-slate-700" />
          ) : null}
        </div>
        {variant === "carousel" ? (
          <Carousel
            images={images}
            dir={ctx.dir}
            labels={{ gallery: labels.gallery, previous: labels.previous, next: labels.next }}
          />
        ) : (
          <LightboxGrid
            images={images}
            dir={ctx.dir}
            editing={ctx.editing}
            counterTexts={counterTexts}
            labels={{
              gallery: labels.gallery,
              openPhoto: labels.openPhoto,
              closePhoto: labels.closePhoto,
              previousPhoto: labels.previousPhoto,
              nextPhoto: labels.nextPhoto,
              previous: labels.previous,
              next: labels.next,
            }}
          />
        )}
      </Container>
    </SectionShell>
  );
}
