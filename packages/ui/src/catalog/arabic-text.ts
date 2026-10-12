// The Arabic half of a bilingual text should be Arabic (P0-05 follow-up): an owner who types the
// English again, or Latin transliteration, gets a warning, not a block. Brand names and numbers
// inside Arabic text are fine, so one Arabic letter is enough.

/** Letters of the Arabic script blocks (Arabic, Supplement, Extended-A, Presentation Forms). */
const ARABIC_LETTER = /[ؠ-يٮ-ۓۺ-ۼݐ-ݿࢠ-ࣉﭐ-ﷻﹰ-ﻼ]/u;

/** True when the text is filled in but contains no Arabic letter. */
export function lacksArabicLetters(text: string | undefined): boolean {
  const value = text?.trim() ?? "";
  return value !== "" && !ARABIC_LETTER.test(value);
}
