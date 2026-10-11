// Font files to preload for the "readex-pro" pair, per page language: the faces the first paint of a
// page needs (Arabic text needs its Latin file too, for spaces and digits). Without a preload the
// browser finds them only after the CSS, which on Arabic pages cost about 1.5 s of first paint in
// Lighthouse's mobile model (P1-10). The site renderer imports this module through its
// "@site/font-preload" alias; Next turns each import into the same hashed URL the pair's CSS uses.
import arabic from "@fontsource-variable/readex-pro/files/readex-pro-arabic-wght-normal.woff2";
import latin from "@fontsource-variable/readex-pro/files/readex-pro-latin-wght-normal.woff2";

const preload: { en: string[]; ar: string[] } = { en: [latin], ar: [arabic, latin] };
export default preload;
