import { defineSection } from "../core/define.ts";
import { Gallery } from "./component.tsx";
import { galleryFields } from "./puck.ts";
import { gallerySchema } from "./schema.ts";
import { galleryUpgrades } from "./upgrades.ts";

const photo = (n: number, en: string, ar: string) => ({
  id: `p${n}`,
  photo: { photoId: `placeholder:gallery-${n}`, alt: { en, ar } },
});

export const gallery = defineSection({
  type: "Gallery",
  version: 1,
  label: "Gallery",
  category: "content",
  schema: gallerySchema,
  fields: galleryFields,
  upgrades: galleryUpgrades,
  defaultProps: {
    _v: 1,
    variant: "grid",
    heading: { en: "Our work", ar: "أعمالنا" },
    intro: { en: "A few recent jobs across Dubai.", ar: "بعض أعمالنا الأخيرة في دبي." },
    items: [
      photo(1, "A freshly cleaned living room", "غرفة معيشة نظيفة"),
      photo(2, "A spotless kitchen", "مطبخ نظيف تمامًا"),
      photo(3, "Clean office desks", "مكاتب نظيفة"),
      photo(4, "A shining bathroom", "حمّام لامع"),
      photo(5, "Fresh carpets", "سجاد منعش"),
      photo(6, "Clear windows", "نوافذ صافية"),
    ],
  },
  Component: Gallery,
});
