// A line diff for the "Save as template" preview (no dependency; research note 2026-10-06 files).
// Longest common subsequence over lines; fine for design files (a few hundred lines each).

export type DiffLine = { kind: "same" | "added" | "removed"; text: string };

const MAX_LINES = 4000;

export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before === "" ? [] : before.split("\n");
  const b = after === "" ? [] : after.split("\n");
  if (a.length > MAX_LINES || b.length > MAX_LINES) {
    // Too big to compare line by line: show it as replaced.
    return [
      ...a.map((text) => ({ kind: "removed" as const, text })),
      ...b.map((text) => ({ kind: "added" as const, text })),
    ];
  }
  // lengths[i][j]: LCS length of a[i..] and b[j..].
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      const row = lengths[i] as Uint32Array;
      row[j] =
        a[i] === b[j]
          ? ((lengths[i + 1] as Uint32Array)[j + 1] ?? 0) + 1
          : Math.max((lengths[i + 1] as Uint32Array)[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] ?? "" });
      i += 1;
      j += 1;
    } else if (
      ((lengths[i + 1] as Uint32Array)[j] ?? 0) >= ((lengths[i] as Uint32Array)[j + 1] ?? 0)
    ) {
      out.push({ kind: "removed", text: a[i] ?? "" });
      i += 1;
    } else {
      out.push({ kind: "added", text: b[j] ?? "" });
      j += 1;
    }
  }
  for (; i < a.length; i += 1) out.push({ kind: "removed", text: a[i] ?? "" });
  for (; j < b.length; j += 1) out.push({ kind: "added", text: b[j] ?? "" });
  return out;
}
