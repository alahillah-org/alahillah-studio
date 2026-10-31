// The placeholder renders to complete HTML in both languages, with the other language linked.
import { prerenderToNodeStream } from "react-dom/static";
import { describe, expect, it } from "vitest";
import { App } from "./App";

async function prerender(locale: "en" | "ar"): Promise<string> {
  const { prelude } = await prerenderToNodeStream(<App locale={locale} />);
  let html = "";
  for await (const chunk of prelude) html += String(chunk);
  return html;
}

describe("partners placeholder", () => {
  it("pre-renders the Arabic page with a link to English", async () => {
    const html = await prerender("ar");
    expect(html).toContain("نظّم طلبات محلك في مكان واحد");
    expect(html).toContain('href="/en/"');
    expect(html).toContain('lang="en"');
    expect(html).toContain(">English<");
    expect(html).not.toContain("Run your shop");
  });

  it("pre-renders the English page with a link to Arabic", async () => {
    const html = await prerender("en");
    // React escapes the apostrophe in "shop's" as &#x27;, so match the rest of the heading.
    expect(html).toContain("orders in one place");
    expect(html).toContain('href="/"');
    expect(html).toContain(">العربية<");
    expect(html).not.toContain("نظّم طلبات");
  });
});
