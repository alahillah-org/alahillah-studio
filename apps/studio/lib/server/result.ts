// What a studio server action returns: a value, or an error message the screen can show (P1-07).
// Known refusals carry their own message; anything else is logged here and reported generically,
// so file paths and database messages stay in the studio's terminal.
import "server-only";
import { DesignError } from "@alahillah/engine/node";
import { z } from "zod";
import { NotStaffError } from "./auth";
import { EditorError } from "./editor";
import { UnsafePathError } from "./paths";
import { StepError } from "./steps";

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; problems?: string[] };

export async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof DesignError)
      return { ok: false, error: "The design is not valid.", problems: [...error.problems] };
    if (
      error instanceof NotStaffError ||
      error instanceof UnsafePathError ||
      error instanceof StepError ||
      error instanceof EditorError
    ) {
      return { ok: false, error: error.message };
    }
    if (error instanceof z.ZodError) {
      return {
        ok: false,
        error: "Check the form.",
        problems: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      };
    }
    console.error("studio action failed", error);
    return { ok: false, error: "Something went wrong. The studio's terminal shows the details." };
  }
}
