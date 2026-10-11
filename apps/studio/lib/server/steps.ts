// Multi-step operations that undo themselves (P1-07: "compensate on failure"). Each step that
// succeeds registers how to undo it; if a later step fails, the undo steps run newest first and
// the original error is reported, with any undo failure added so nothing is silently left behind.

export type Step = {
  name: string;
  run: () => Promise<void>;
  /** Undoes `run` after it succeeded. */
  undo?: () => Promise<void>;
  /**
   * The step writes several things and can fail part-way: run `undo` for it too when it fails.
   * Its undo must then be safe when nothing (or only part) was written.
   */
  undoIfFailed?: boolean;
};

export class StepError extends Error {
  readonly step: string;
  /** Undo steps that failed too: what may be left behind, for the message. */
  readonly undoFailures: string[];

  constructor(step: string, cause: unknown, undoFailures: string[]) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(
      undoFailures.length > 0
        ? `${step} failed: ${reason}. Cleaning up also failed: ${undoFailures.join("; ")}`
        : `${step} failed: ${reason}`,
      { cause },
    );
    this.name = "StepError";
    this.step = step;
    this.undoFailures = undoFailures;
  }
}

export async function runSteps(steps: readonly Step[]): Promise<void> {
  const done: Step[] = [];
  for (const step of steps) {
    try {
      await step.run();
      done.push(step);
    } catch (error) {
      const undoFailures: string[] = [];
      const toUndo = step.undoIfFailed ? [step, ...done.reverse()] : done.reverse();
      for (const finished of toUndo) {
        if (!finished.undo) continue;
        try {
          await finished.undo();
        } catch (undoError) {
          undoFailures.push(
            `${finished.name}: ${undoError instanceof Error ? undoError.message : String(undoError)}`,
          );
        }
      }
      throw new StepError(step.name, error, undoFailures);
    }
  }
}
