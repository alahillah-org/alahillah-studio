// What a form says when the database rules (the @alahillah/data Zod schemas) refuse a value: the
// field and a short translated reason, never Zod's English wording (code review P1-08 M1).

/** The parts of a Zod issue this needs (the schemas live in @alahillah/data). */
type Issue = { code: string; path: readonly PropertyKey[]; message: string };

export type ProblemField = "name" | "shortDesc" | "body" | "priceLabel" | "alt";
/** `text`: too long, or characters a plain text can't hold (control or direction marks). */
export type ProblemKind = "required" | "text" | "invalid";
export type FormProblem = { field: ProblemField | null; kind: ProblemKind };

const FIELDS: Record<string, ProblemField> = {
  name: "name",
  short_desc: "shortDesc",
  body: "body",
  price_label: "priceLabel",
  alt: "alt",
};

/** One problem per field (the first), in the order the issues came. */
export function formProblems(issues: readonly Issue[]): FormProblem[] {
  const seen = new Set<string>();
  const problems: FormProblem[] = [];
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (seen.has(key)) continue;
    seen.add(key);
    const kind: ProblemKind =
      issue.code === "custom" && /required/i.test(issue.message)
        ? "required"
        : issue.code === "too_big" || (issue.code === "custom" && /characters/i.test(issue.message))
          ? "text"
          : "invalid";
    problems.push({ field: FIELDS[key] ?? null, kind });
  }
  return problems;
}
