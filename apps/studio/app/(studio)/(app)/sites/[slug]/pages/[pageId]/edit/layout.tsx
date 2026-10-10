import "@puckeditor/core/puck.css";
// Every approved pair's font faces, without variables: the canvas takes the site's own pair from
// its theme (lib/editor/canvas.tsx), and the studio chrome keeps its default.
import "@alahillah/ui/fonts/all-faces.css";
import type { ReactNode } from "react";

export default function EditorLayout({ children }: { children: ReactNode }) {
  return children;
}
