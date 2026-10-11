// Modules next.config.ts aliases to the snapshot theme's font pair (turbopack.resolveAlias).

/** The pair's font files to preload, per page language (@alahillah/ui/fonts/<pair>.preload). */
declare module "@site/font-preload" {
  const preload: { en: string[]; ar: string[] };
  export default preload;
}
