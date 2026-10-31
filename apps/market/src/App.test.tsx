// The placeholder renders to complete HTML on the server in both languages. This is the
// foundation of the pre-rendered SEO pages (docs/research/2026-10-31-M1-01-foundation.md §1).
import { prerenderToNodeStream } from "react-dom/static";
import { describe, expect, it } from "vitest";
import { App } from "./App";

async function prerender(locale: "en" | "ar"): Promise<string> {
  const { prelude } = await prerenderToNodeStream(<App locale={locale} />);
  let html = "";
  for await (const chunk of prelude) html += String(chunk);
  return html;
}

describe("market placeholder", () => {
  it("pre-renders the Arabic page with a link to English", async () => {
    const html = await prerender("ar");
    expect(html).toContain("خدمات محلية في الجبيل، قريبًا");
    expect(html).toContain('href="/en/"');
    expect(html).toContain('lang="en"');
    expect(html).toContain(">English<");
    expect(html).not.toContain("Local services in Jubail");
  });

  it("pre-renders the English page with a link to Arabic", async () => {
    const html = await prerender("en");
    expect(html).toContain("Local services in Jubail, coming soon");
    expect(html).toContain('href="/"');
    expect(html).toContain(">العربية<");
    expect(html).not.toContain("خدمات محلية");
  });
});
