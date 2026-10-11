import type { MetadataRoute } from "next";
import { sitemapEntries } from "../lib/seo";
import { getBuild } from "../lib/snapshot";

// out/sitemap.xml: every page and service page with its language alternates. A static file: the
// export requires force-static (research note P1-10 Next.js, section 4). No lastModified: the
// same snapshot must give the same bytes.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(getBuild().snapshot);
}
