import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ResolvedImage } from "./context.ts";
import { Picture } from "./image.tsx";

const image: ResolvedImage = {
  src: "/_img/abc/1920.jpg",
  srcSet: "/_img/abc/480.jpg 480w, /_img/abc/1920.jpg 1920w",
  sources: [{ type: "image/avif", srcSet: "/_img/abc/480.avif 480w, /_img/abc/1920.avif 1920w" }],
  width: 1920,
  height: 1280,
  alt: "A clean kitchen",
  position: "50% 30%",
};

describe("Picture", () => {
  it("offers AVIF first and keeps the alt text, size and focal point on the fallback <img>", () => {
    const html = renderToStaticMarkup(<Picture image={image} sizes="100vw" className="x" />);
    expect(html).toBe(
      '<picture><source type="image/avif" srcSet="/_img/abc/480.avif 480w, /_img/abc/1920.avif 1920w" sizes="100vw"/>' +
        '<img src="/_img/abc/1920.jpg" srcSet="/_img/abc/480.jpg 480w, /_img/abc/1920.jpg 1920w" sizes="100vw" width="1920" height="1280" alt="A clean kitchen" loading="lazy" decoding="async" style="object-position:50% 30%" class="x"/></picture>',
    );
  });

  it("fetches the priority image first and never lazily", () => {
    const html = renderToStaticMarkup(<Picture image={image} priority />);
    expect(html).toContain('fetchPriority="high"');
    expect(html).toContain('loading="eager"');
    expect(html).not.toContain("decoding");
  });

  it("is a bare <img> without other formats (placeholders), as before", () => {
    const { src, width, height, alt, position } = image;
    const html = renderToStaticMarkup(
      <Picture image={{ src, width, height, alt, position }} sizes="100vw" />,
    );
    expect(html.startsWith("<img ")).toBe(true);
    expect(html).not.toContain("sizes");
  });
});
