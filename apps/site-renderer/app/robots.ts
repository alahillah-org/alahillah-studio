import type { MetadataRoute } from "next";
import { robotsFile } from "../lib/seo";
import { getBuild } from "../lib/snapshot";

// out/robots.txt: crawling allowed everywhere, also on demos (they are kept out of search by the
// router's noindex header, which crawlers must be allowed to fetch).
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return robotsFile(getBuild().snapshot);
}
