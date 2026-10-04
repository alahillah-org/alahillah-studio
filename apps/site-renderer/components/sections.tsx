// Spike sections (P0-03): server components only (no client components). Real versioned sections live in
// packages/sections (P1-06). Logical Tailwind classes only, so the same markup works in RTL.
import type { LocalizedImage, LocalizedSection } from "../lib/site";

// A plain <img>: the static export has no image optimizer (`images.unoptimized`).
function Picture({ image, priority }: { image: LocalizedImage; priority?: boolean }) {
  return (
    <img
      src={image.src}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className="h-auto w-full rounded-lg"
    />
  );
}

function Paragraphs({ body }: { body: string[] }) {
  return body.map((text, index) => (
    <p key={index} className="mt-4 text-lg text-slate-700">
      {text}
    </p>
  ));
}

export function Section({ section }: { section: LocalizedSection }) {
  switch (section.type) {
    case "Hero":
      return (
        <section className="grid items-center gap-8 py-12 md:grid-cols-2">
          <div className="text-start">
            <h1 className="text-4xl font-bold text-slate-900">{section.title}</h1>
            {section.subtitle ? (
              <p className="mt-4 text-xl text-slate-700">{section.subtitle}</p>
            ) : null}
          </div>
          {section.image ? <Picture image={section.image} priority /> : null}
        </section>
      );
    case "TextBlock":
      return (
        <section className="max-w-3xl py-10 text-start">
          <h2 className="text-2xl font-semibold text-slate-900">{section.heading}</h2>
          <Paragraphs body={section.body} />
        </section>
      );
    case "ImageText":
      return (
        <section className="grid items-center gap-8 py-10 md:grid-cols-2">
          <Picture image={section.image} />
          <div className="text-start">
            <h2 className="text-2xl font-semibold text-slate-900">{section.heading}</h2>
            <Paragraphs body={section.body} />
          </div>
        </section>
      );
    case "ServicesGrid":
      return (
        <section className="py-10 text-start">
          <h2 className="text-2xl font-semibold text-slate-900">{section.heading}</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {section.services.map((service) => (
              <li
                key={service.id}
                data-service-id={service.id}
                className="rounded-lg border border-slate-200 px-5 py-4 text-lg text-slate-900"
              >
                {/* Owner-typed text: isolate it so mixed-script names lay out correctly. */}
                <bdi>{service.name}</bdi>
              </li>
            ))}
          </ul>
        </section>
      );
  }
}
