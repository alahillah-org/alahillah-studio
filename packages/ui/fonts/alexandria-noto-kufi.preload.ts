// Font files to preload for the "alexandria-noto-kufi" pair, per page language: the faces the first paint of a
// page needs (Arabic text needs its Latin file too, for spaces and digits). Without a preload the
// browser finds them only after the CSS, which on Arabic pages cost about 1.5 s of first paint in
// Lighthouse's mobile model (P1-10). The site renderer imports this module through its
// "@site/font-preload" alias; Next turns each import into the same hashed URL the pair's CSS uses.
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
import notoKufiArabic from "@fontsource-variable/noto-kufi-arabic/files/noto-kufi-arabic-arabic-wght-normal.woff2";
import notoKufiLatin from "@fontsource-variable/noto-kufi-arabic/files/noto-kufi-arabic-latin-wght-normal.woff2";
import alexandriaArabic from "@fontsource-variable/alexandria/files/alexandria-arabic-wght-normal.woff2";
import alexandriaLatin from "@fontsource-variable/alexandria/files/alexandria-latin-wght-normal.woff2";

const preload: { en: string[]; ar: string[] } = {
  en: [interLatin],
  ar: [notoKufiArabic, alexandriaArabic, notoKufiLatin, alexandriaLatin],
};
export default preload;
