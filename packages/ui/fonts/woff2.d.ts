// A font file imported by the preload lists: bundlers (Next, Vite) give its public URL.
declare module "*.woff2" {
  const url: string;
  export default url;
}
