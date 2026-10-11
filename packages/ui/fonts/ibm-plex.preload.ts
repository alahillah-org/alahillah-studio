// Font files to preload for the "ibm-plex" pair, per page language: the faces the first paint of a
// page needs (Arabic text needs its Latin file too, for spaces and digits). Without a preload the
// browser finds them only after the CSS, which on Arabic pages cost about 1.5 s of first paint in
// Lighthouse's mobile model (P1-10). The site renderer imports this module through its
// "@site/font-preload" alias; Next turns each import into the same hashed URL the pair's CSS uses.
import arabic400 from "@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2";
import arabic700 from "@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2";
import latin400 from "@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-latin-400-normal.woff2";
import latin700 from "@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-latin-700-normal.woff2";

const preload: { en: string[]; ar: string[] } = {
  en: [latin400, latin700],
  ar: [arabic400, arabic700, latin400, latin700],
};
export default preload;
