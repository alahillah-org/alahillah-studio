/**
 * Icon convention (plan §22): an icon that points along the reading direction (arrows, chevrons
 * for next/previous, "go" or "back") gets this class, so it points the other way in Arabic.
 * Icons that don't mean a direction (check, close, search, chevron-down) never flip.
 *
 *   <ChevronRightIcon className={FLIP_IN_RTL} />   // "next" in English and in Arabic
 */
export const FLIP_IN_RTL = "rtl:rotate-180";
