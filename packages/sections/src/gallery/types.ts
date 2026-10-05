import type { ReactNode } from "react";
import type { ResolvedImage } from "../core/context.ts";

/** A gallery photo ready for the client components (serializable on the site). */
export type GalleryImage = ResolvedImage & { id: string; caption?: ReactNode };

export type GalleryLabels = {
  gallery: string;
  openPhoto: string;
  closePhoto: string;
  previousPhoto: string;
  nextPhoto: string;
  previous: string;
  next: string;
};
