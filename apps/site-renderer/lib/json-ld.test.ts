import { BUSINESS_TYPES } from "@alahillah/engine";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { editedSnapshot, sampleSnapshot } from "../test/fixture.ts";
import { jsonLdText, localBusiness } from "./json-ld.ts";

/**
 * Google's LocalBusiness rules as a strict schema (research note P1-10 Turnstile/forms/JSON-LD,
 * section C): `name` and `address` required; telephone with the country code; opening hours as
 * day names with hh:mm:ss times; absolute https URLs; a schema.org LocalBusiness type.
 */
const url = z.url({ protocol: /^https$/ });
const localBusinessSchema = z.strictObject({
  "@context": z.literal("https://schema.org"),
  "@type": z.enum(["LocalBusiness", ...BUSINESS_TYPES]),
  "@id": url.exactOptional(),
  url: url.exactOptional(),
  name: z.string().min(1),
  address: z.strictObject({
    "@type": z.literal("PostalAddress"),
    streetAddress: z.string().min(1),
    addressCountry: z.string().regex(/^[A-Z]{2}$/),
  }),
  telephone: z
    .string()
    .regex(/^\+[1-9][0-9]{6,14}$/)
    .exactOptional(),
  email: z.email().exactOptional(),
  openingHoursSpecification: z
    .array(
      z.strictObject({
        "@type": z.literal("OpeningHoursSpecification"),
        dayOfWeek: z
          .array(
            z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
          )
          .min(1),
        opens: z.string().regex(/^[0-2][0-9]:[0-5][0-9]:00$/),
        closes: z.string().regex(/^[0-2][0-9]:[0-5][0-9]:00$/),
      }),
    )
    .exactOptional(),
  sameAs: z.array(url).exactOptional(),
  hasMap: url.exactOptional(),
  image: url.exactOptional(),
});

const IMAGE = "/_img/abc/og-600-450.jpg";

describe("LocalBusiness JSON-LD (acceptance criterion 2)", () => {
  it("validates in both languages, as one business with the same @id", () => {
    const snapshot = sampleSnapshot();
    const en = localBusinessSchema.parse(localBusiness(snapshot, "en", { image: IMAGE }));
    const ar = localBusinessSchema.parse(localBusiness(snapshot, "ar", { image: IMAGE }));
    expect(en["@id"]).toBe("https://www.brightclean.example/#business");
    expect(ar["@id"]).toBe(en["@id"]);
    expect(en).toMatchObject({
      "@type": "HomeAndConstructionBusiness",
      name: "Bright Clean",
      url: "https://www.brightclean.example/en/",
      address: { streetAddress: "Office 12, Sheikh Zayed Road, Dubai", addressCountry: "AE" },
      telephone: "+97141234567",
      image: `https://www.brightclean.example${IMAGE}`,
    });
    expect(ar).toMatchObject({
      name: "برايت كلين",
      url: "https://www.brightclean.example/ar/",
      address: { streetAddress: "مكتب 12، شارع الشيخ زايد، دبي" },
    });
    expect(en.openingHoursSpecification).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"],
        opens: "08:00:00",
        closes: "20:00:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Friday"],
        opens: "14:00:00",
        closes: "20:00:00",
      },
    ]);
  });

  it("is a plain LocalBusiness without a business type", () => {
    const snapshot = editedSnapshot((design) => {
      delete design.site.profile.businessType;
    });
    expect(localBusiness(snapshot, "en", { image: null })?.["@type"]).toBe("LocalBusiness");
  });

  it("is left out of a language without the address Google requires (never the other language's)", () => {
    const snapshot = editedSnapshot((design) => {
      design.site.profile.location.address = { en: "Office 12, Sheikh Zayed Road, Dubai" };
    });
    expect(localBusiness(snapshot, "ar", { image: null })).toBeNull();
    expect(localBusiness(snapshot, "en", { image: null })).not.toBeNull();
  });
});

describe("jsonLdText", () => {
  it("can't be closed or commented out by company text", () => {
    const text = jsonLdText({ name: "Bob</script><img src=x onerror=alert(1)> <!--<script>" });
    expect(text).not.toMatch(/[<>&]/);
    expect(JSON.parse(text)).toEqual({
      name: "Bob</script><img src=x onerror=alert(1)> <!--<script>",
    });
  });

  it("keeps Arabic and line separators intact for the parser", () => {
    const value = { name: "برايت كلين\u2028&\u2029" };
    const text = jsonLdText(value);
    expect(text).not.toMatch(/[\u2028\u2029]/);
    expect(JSON.parse(text)).toEqual(value);
  });
});
